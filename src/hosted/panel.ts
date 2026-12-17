import type { IncomingMessage, ServerResponse } from "node:http";
import type { Runtime } from "../runtime.js";
import { formatPhone, normalizePhone } from "../domain/phone.js";
import { log } from "../logger.js";
import { UserFacingError } from "../errors.js";
import { STATE_MESSAGE, type Tenant } from "./tenants.js";
import { signBody } from "./provisioning.js";
import { emailCodigo } from "./email.js";
import { SESSION_COOKIE, readCookie, sessionCookie, type SessionStore } from "./sessions.js";
import type { OAuthStore } from "../transport/oauth.js";
import type { AudioFile } from "../providers/voice/types.js";
import { cleanTuning, TRAINING_LIMITS, VOICE_STYLES, type VoiceSettings } from "../services/voice-settings.js";
import {
  emailFromCode,
  googleAuthUrl,
  newState,
  readStateCookie,
  safeReturn,
  stateCookie,
  type GoogleConfig,
} from "./google.js";

/**
 * API do painel do cliente (/api/painel/*). A tela fica no site (wpp.prismax.tech/painel) e fala com
 * esta API com cookie de sessão (mesmo site: prismax.tech). Escritas exigem o cabeçalho
 * X-WVM-Painel e a origem do painel, o que barra formulários forjados de outros sites.
 */

type Send = (res: ServerResponse, status: number, body: unknown, type?: string) => void;
type ReadBody = (req: IncomingMessage, max: number) => Promise<string>;

export interface PanelDeps {
  rt: Runtime;
  sessions: SessionStore;
  send: Send;
  readBody: ReadBody;
  oauth?: OAuthStore;
  /** Para testes: troca o fetch usado com o Google. */
  googleFetch?: typeof fetch;
}

const MAX_VOICE_BYTES = 12_000_000;
const MAX_VOICE_SAMPLES = 6;
/** Prévias já geradas ficam na memória: ouvir de novo a mesma frase com o mesmo ajuste é de graça. */
const MAX_PREVIEWS = 80;
/** Abaixo disto o treino pausa, para sobrar áudio para os envios de quem já usa. */
const MIN_PROVIDER_CHARS = 4_000;
const LOW_PROVIDER_CHARS = 20_000;
const VOICE_PAUSED = "O treino de voz está pausado por algumas horas. Os seus áudios continuam saindo normalmente.";
const AUDIO_TYPES = /^audio\/(webm|ogg|mpeg|mp3|mp4|m4a|x-m4a|aac|wav|x-wav|wave)(;.*)?$/;

function audioExt(tipo: string): string {
  if (tipo.includes("webm")) return "webm";
  if (tipo.includes("ogg")) return "ogg";
  if (tipo.includes("wav")) return "wav";
  return /mp4|m4a|aac/.test(tipo) ? "m4a" : "mp3";
}

function sendAudio(res: ServerResponse, out: { audio: Buffer; mimetype: string }): void {
  if (res.headersSent) return;
  res.writeHead(200, {
    "content-type": out.mimetype,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(out.audio);
}

/** Limite simples em memória por IP e rota (login e clonagem). */
class Throttle {
  private hits = new Map<string, number[]>();
  allow(key: string, max: number, windowMs: number): boolean {
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 5000) this.hits.clear();
    return true;
  }
}

function clientIp(req: IncomingMessage): string {
  return String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "")
    .split(",")[0]!
    .trim();
}

function maskEmail(e?: string): string | undefined {
  if (!e) return undefined;
  const [u, d] = e.split("@");
  if (!u || !d) return e;
  return `${u.slice(0, 2)}${"•".repeat(Math.max(1, Math.min(6, u.length - 2)))}@${d}`;
}

export function createPanel(deps: PanelDeps) {
  const { rt, sessions, send, readBody, oauth, googleFetch } = deps;
  const c = rt.config;
  const prov = rt.provisioning!;
  const throttle = new Throttle();
  const previews = new Map<string, { audio: Buffer; mimetype: string }>();
  const panelOrigin = c.PANEL_URL ? new URL(c.PANEL_URL).origin : undefined;
  const publicBase = c.PUBLIC_URL!.replace(/\/+$/, "");
  const secure = publicBase.startsWith("https");
  const google: GoogleConfig | undefined =
    c.GOOGLE_CLIENT_ID && c.GOOGLE_CLIENT_SECRET
      ? {
          clientId: c.GOOGLE_CLIENT_ID,
          clientSecret: c.GOOGLE_CLIENT_SECRET,
          redirectUri: `${publicBase}/api/painel/google/retorno`,
        }
      : undefined;

  /** Há saldo no provedor para treinar? Avisa o operador quando está acabando (uma vez por dia). */
  async function voiceBudget(tenantId: string): Promise<boolean> {
    const left = await rt.providers.tts.remainingChars?.().catch((err) => {
      log.warn("não li o saldo de voz", { cliente: tenantId, erro: (err as Error).message });
      return undefined;
    });
    if (left === undefined) return true;
    if (left < LOW_PROVIDER_CHARS && throttle.allow("saldo-voz", 1, 86_400_000))
      void prov.notifyOperator("Saldo de voz acabando", [
        `Restam ${left.toLocaleString("pt-BR")} caracteres na conta de voz.`,
        `Abaixo de ${MIN_PROVIDER_CHARS.toLocaleString("pt-BR")} o treino de voz dos clientes pausa sozinho.`,
      ]);
    return left >= MIN_PROVIDER_CHARS;
  }

  /** Apaga no provedor um clone que saiu de uso (libera a vaga na conta). */
  async function removeVoice(id: string | undefined, keep?: string): Promise<void> {
    if (!id || id === keep || !rt.providers.tts.deleteVoice) return;
    await rt.providers.tts
      .deleteVoice(id)
      .catch((err) => log.warn("não apaguei a voz antiga", { erro: (err as Error).message }));
  }

  function redirect(res: ServerResponse, location: string, cookies: string[] = []): void {
    const h: Record<string, string | string[]> = {
      location,
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    };
    if (cookies.length) h["set-cookie"] = cookies;
    res.writeHead(302, h);
    res.end();
  }

  function cors(req: IncomingMessage, res: ServerResponse): void {
    const origin = req.headers.origin;
    if (origin && origin === panelOrigin) {
      res.setHeader("access-control-allow-origin", origin);
      res.setHeader("access-control-allow-credentials", "true");
      res.setHeader("access-control-allow-headers", "content-type, x-wvm-painel");
      res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
      res.setHeader("access-control-max-age", "600");
      res.setHeader("vary", "origin");
    }
  }

  /** Escritas: só do painel (origem conferida) e com o cabeçalho próprio (força o preflight do CORS). */
  function writeAllowed(req: IncomingMessage): boolean {
    if (req.method !== "POST") return false;
    if (req.headers["x-wvm-painel"] !== "1") return false;
    const origin = req.headers.origin;
    return !origin || origin === panelOrigin || origin === publicBase;
  }

  async function json<T = Record<string, unknown>>(req: IncomingMessage, max = 16_000): Promise<T> {
    try {
      return JSON.parse((await readBody(req, max)) || "{}") as T;
    } catch {
      throw new UserFacingError("Pedido inválido.", "json_invalido");
    }
  }

  async function currentTenant(req: IncomingMessage): Promise<Tenant | undefined> {
    const id = await sessions.get(readCookie(req.headers.cookie, SESSION_COOKIE));
    if (!id) return undefined;
    return (await rt.tenants!.list()).find((t) => t.id === id);
  }

  async function startSession(res: ServerResponse, tenantId: string): Promise<void> {
    const token = await sessions.create(tenantId);
    res.setHeader("set-cookie", sessionCookie(token, secure));
  }

  /** Tudo o que o painel mostra, num pedido só. */
  async function summary(t: Tenant) {
    let whatsapp = "sem_instancia";
    let tenant = t;
    if (t.instancia) {
      try {
        const r = await prov.syncConnection(t.id);
        whatsapp = r.whatsapp;
        tenant = r.tenant;
      } catch (err) {
        whatsapp = "desconhecido";
        log.warn("painel: estado do WhatsApp falhou", { cliente: t.id, erro: (err as Error).message });
      }
    }
    const ativo = tenant.estado === "ativo";
    const ctx = tenant.instancia ? rt.tenantContext(tenant) : undefined;
    const token = ativo ? rt.tenants!.revealToken(tenant) : undefined;
    const voz: VoiceSettings = ctx ? await ctx.voice.get() : {};
    const uso = ctx ? await ctx.usage.snapshot() : undefined;
    const ics = ativo && ctx ? `${publicBase}/agenda/${tenant.id}.${await ctx.agenda.icsSecret()}.ics` : undefined;
    return {
      ok: true,
      cliente: {
        nome: tenant.nome ?? null,
        email: tenant.email ?? null,
        telefone: tenant.telefone ? formatPhone(tenant.telefone) : null,
        estado: tenant.estado,
        desde: tenant.criadoEm,
        mensagem: STATE_MESSAGE[tenant.estado] || null,
      },
      whatsapp: { estado: whatsapp },
      conector: {
        endereco: `${publicBase}/mcp`,
        link: token ? prov.connectorUrl(token) : null,
        criadoEm: ativo ? (tenant.tokenCriadoEm ?? null) : null,
        assistentes: ativo && oauth ? await oauth.connectedClients(tenant.id, tenant.tokenHash) : [],
      },
      voz: {
        disponivel: rt.providers.tts.supportsClone,
        clonada: Boolean(voz.clonada),
        nome: voz.nome ?? null,
        desde: voz.consentimentoEm ?? null,
        emTeste: Boolean(voz.teste),
        ajustes: voz.ajustes ?? null,
        versoes: VOICE_STYLES,
        restante: ctx ? await ctx.voice.remaining() : null,
      },
      uso: uso ?? null,
      agenda: ics ? { ics } : null,
      assinatura: { cancelavel: Boolean(tenant.assinaturaId) && tenant.estado !== "desativado" },
    };
  }

  async function handle(req: IncomingMessage, res: ServerResponse, path: string, url: URL): Promise<void> {
    const sub = path.slice("/api/painel".length) || "/";

    // Link do e-mail: abre direto no navegador (GET), cria a sessão e volta para o painel.
    if (sub === "/entrar/link" && req.method === "GET") {
      const r = await sessions.useLink(url.searchParams.get("t") ?? "");
      const dest = prov.panelUrl();
      if (!r) {
        res.writeHead(302, { location: `${dest}?erro=link`, "cache-control": "no-store" });
        return void res.end();
      }
      await startSession(res, r.tenantId);
      res.writeHead(302, { location: dest, "cache-control": "no-store", "referrer-policy": "no-referrer" });
      return void res.end();
    }

    // Quais jeitos de entrar estão ligados (o painel mostra o botão do Google só se houver).
    if (sub === "/entrar/opcoes" && req.method === "GET") return send(res, 200, { ok: true, google: Boolean(google) });

    // Entrar com Google: vai ao Google e volta para o painel ou para a página de autorização.
    if (sub === "/google/inicio" && req.method === "GET") {
      if (!google) return send(res, 404, { ok: false, erro: "Entrar com Google está desligado." });
      if (!throttle.allow(`google:${clientIp(req)}`, 30, 3_600_000))
        return send(res, 429, { ok: false, erro: "Muitas tentativas. Espere alguns minutos." });
      const state = newState();
      const volta = safeReturn(url.searchParams.get("volta"));
      return redirect(res, googleAuthUrl(google, state), [stateCookie(state, volta, secure)]);
    }

    if (sub === "/google/retorno" && req.method === "GET") {
      const saved = readStateCookie(req.headers.cookie);
      const clear = stateCookie("x", "", secure, 0);
      const volta = safeReturn(saved?.volta);
      const fail = (motivo: string) =>
        redirect(res, volta ? `${publicBase}${volta}&google=${motivo}` : `${prov.panelUrl()}?erro=google_${motivo}`, [
          clear,
        ]);
      if (!google) return fail("erro");
      if (!saved || saved.state !== url.searchParams.get("state")) return fail("erro");
      const code = url.searchParams.get("code");
      if (!code) return fail(url.searchParams.get("error") === "access_denied" ? "cancelado" : "erro");
      let email: string;
      try {
        email = await emailFromCode(google, code, googleFetch);
      } catch (err) {
        log.warn("painel: entrar com Google falhou", { erro: (err as Error).message });
        return fail("erro");
      }
      const t = await sessions.tenantByEmail(email);
      if (!t) return fail("sem_assinatura");
      const token = await sessions.create(t.id);
      return redirect(res, volta ? `${publicBase}${volta}` : prov.panelUrl(), [clear, sessionCookie(token, secure)]);
    }

    if (req.method !== "GET" && !writeAllowed(req)) return send(res, 403, { ok: false, erro: "Pedido recusado." });

    if (sub === "/entrar") {
      if (!throttle.allow(`entrar:${clientIp(req)}`, 10, 3_600_000))
        return send(res, 429, { ok: false, erro: "Muitas tentativas. Espere alguns minutos." });
      const b = await json<{ email?: string }>(req);
      const email = String(b.email ?? "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200)
        return send(res, 400, { ok: false, erro: "Confira o e-mail." });
      const r = await sessions.startLogin(email);
      if ("motivo" in r) {
        if (r.motivo === "limite")
          return send(res, 429, { ok: false, erro: "Já mandamos vários códigos. Espere um pouco e tente de novo." });
        // Não revela se o e-mail é de cliente.
        return send(res, 200, { ok: true });
      }
      const link = `${publicBase}/api/painel/entrar/link?t=${r.linkToken}`;
      const sent = prov.mailer?.enabled
        ? await prov.mailer.send({ to: r.tenant.email!, ...emailCodigo({ nome: r.tenant.nome, codigo: r.code, link }) })
        : false;
      if (!sent) log.warn("painel: código de acesso não saiu por e-mail", { cliente: r.tenant.id });
      return send(res, 200, { ok: true });
    }

    if (sub === "/entrar/codigo") {
      if (!throttle.allow(`codigo:${clientIp(req)}`, 20, 3_600_000))
        return send(res, 429, { ok: false, erro: "Muitas tentativas. Espere alguns minutos." });
      const b = await json<{ email?: string; codigo?: string }>(req);
      const id = await sessions.verifyCode(String(b.email ?? ""), String(b.codigo ?? ""));
      if (!id) return send(res, 401, { ok: false, erro: "Código errado ou vencido. Confira ou peça outro." });
      await startSession(res, id);
      return send(res, 200, { ok: true });
    }

    if (sub === "/sair") {
      await sessions.destroy(readCookie(req.headers.cookie, SESSION_COOKIE));
      res.setHeader("set-cookie", sessionCookie("x", secure, 0));
      return send(res, 200, { ok: true });
    }

    const t = await currentTenant(req);
    if (!t) return send(res, 401, { ok: false, erro: "Entre com o seu e-mail para continuar." });

    if (sub === "/eu" && req.method === "GET") return send(res, 200, await summary(t));

    if (sub === "/whatsapp/conectar") {
      if (t.estado === "suspenso" || t.estado === "desativado")
        return send(res, 403, { ok: false, erro: STATE_MESSAGE[t.estado] });
      if (!throttle.allow(`qr:${t.id}`, 30, 600_000))
        return send(res, 429, { ok: false, erro: "Muitos pedidos de QR Code. Espere alguns minutos." });
      const b = await json<{ telefone?: string }>(req);
      const tel = b.telefone ? normalizePhone(b.telefone) : undefined;
      if (b.telefone && !tel) return send(res, 400, { ok: false, erro: "Confira o número, com DDD." });
      try {
        const r = await prov.connectFor(t.id, tel ?? undefined);
        return send(res, 200, {
          ok: true,
          qr: r.qrImageBase64 ? `data:image/png;base64,${r.qrImageBase64}` : null,
          qrTexto: r.qrCode ?? null,
          codigo: r.pairingCode ?? null,
        });
      } catch (err) {
        log.warn("painel: QR falhou", { cliente: t.id, erro: (err as Error).message });
        return send(res, 502, { ok: false, erro: "Não consegui gerar o QR Code agora. Tente de novo em instantes." });
      }
    }

    if (sub === "/whatsapp/estado" && req.method === "GET") {
      const r = await prov.syncConnection(t.id);
      return send(res, 200, { ok: true, whatsapp: r.whatsapp, estado: r.tenant.estado, ativou: r.ativou });
    }

    if (sub === "/whatsapp/desconectar") {
      if (!t.instancia || !rt.providers.wa.disconnect)
        return send(res, 400, { ok: false, erro: "Nada para desconectar." });
      await rt.providers.wa.disconnect({ name: t.instancia, token: t.instanciaToken });
      if (t.estado === "ativo") await rt.tenants!.transition(t.id, "aguardando_conexao", "desconectado pelo cliente");
      return send(res, 200, { ok: true });
    }

    if (sub === "/link/novo") {
      if (t.estado !== "ativo") return send(res, 403, { ok: false, erro: "Conecte o WhatsApp antes." });
      const token = await rt.tenants!.issueToken(t.id);
      return send(res, 200, { ok: true, link: prov.connectorUrl(token) });
    }

    // Treino da voz: cria em teste, a pessoa compara versões e só o que ela aprova vale nos envios.
    if (sub === "/voz") {
      if (t.estado !== "ativo") return send(res, 403, { ok: false, erro: "Conecte o WhatsApp antes de gravar a voz." });
      const tts = rt.providers.tts;
      if (!tts.supportsClone)
        return send(res, 400, { ok: false, erro: "A clonagem de voz não está disponível agora." });
      if (!throttle.allow(`voz:${t.id}`, 6, 86_400_000))
        return send(res, 429, { ok: false, erro: "Muitas tentativas hoje. Tente de novo amanhã." });
      const b = await json<{
        amostras?: { audio?: string; tipo?: string }[];
        audio?: string;
        tipo?: string;
        ruido?: boolean;
        consentimento?: boolean;
      }>(req, MAX_VOICE_BYTES * 1.4);
      if (b.consentimento !== true)
        return send(res, 400, { ok: false, erro: "Confirme que a voz é sua e que autoriza a clonagem." });
      const amostras = Array.isArray(b.amostras) ? b.amostras : [{ audio: b.audio, tipo: b.tipo }];
      if (!amostras.length || amostras.length > MAX_VOICE_SAMPLES)
        return send(res, 400, { ok: false, erro: "Envie de 1 a 6 gravações." });
      const files: AudioFile[] = [];
      for (const a of amostras) {
        const tipo = String(a?.tipo ?? "");
        if (!AUDIO_TYPES.test(tipo)) return send(res, 400, { ok: false, erro: "Formato de áudio não aceito." });
        files.push({
          data: Buffer.from(String(a?.audio ?? ""), "base64"),
          mimetype: tipo.split(";")[0]!,
          filename: `amostra-${files.length + 1}.${audioExt(tipo)}`,
        });
      }
      const bytes = files.reduce((n, f) => n + f.data.length, 0);
      if (bytes < 40_000)
        return send(res, 400, { ok: false, erro: "Áudio curto demais. Grave pelo menos 30 segundos." });
      if (bytes > MAX_VOICE_BYTES) return send(res, 413, { ok: false, erro: "Áudio grande demais (máx. 12 MB)." });
      if (!(await voiceBudget(t.id))) return send(res, 503, { ok: false, erro: VOICE_PAUSED });
      const ctx = rt.tenantContext(t);
      await ctx.voice.reserveCreation();
      try {
        const r = await tts.cloneVoice(
          `${(t.nome ?? "Cliente").split(/\s+/)[0]} · ${t.id}`,
          files,
          "Voz do próprio dono, clonada com consentimento pelo painel do WhatsApp Voice MCP.",
          // Só o painel sabe medir o fundo; arquivo enviado de fora passa sempre pela limpeza.
          { limparRuido: b.ruido !== false },
        );
        const now = new Date().toISOString();
        const antiga = await ctx.voice.setDraft({ vozId: r.voiceId, criadaEm: now, consentimentoEm: now });
        await removeVoice(antiga, r.voiceId);
        await ctx.audit.write({
          acao: "clonar_voz",
          status: r.requiresVerification ? "precisa_verificacao" : "em_teste",
          detalhe: `pelo painel, com consentimento, ${files.length} gravação(ões)`,
        });
        return send(res, 200, { ok: true, restante: await ctx.voice.remaining() });
      } catch (err) {
        await ctx.voice.refund("criacao");
        log.warn("painel: clonagem falhou", { cliente: t.id, erro: (err as Error).message });
        return send(res, 502, {
          ok: false,
          erro: "Não consegui criar a voz agora. Essa tentativa não foi descontada: tente de novo em instantes.",
        });
      }
    }

    // Prévia de uma versão ou de um ajuste fino. Não gasta o áudio do plano: tem teto próprio.
    if (sub === "/voz/previa") {
      if (t.estado !== "ativo") return send(res, 403, { ok: false, erro: "Conecte o WhatsApp antes." });
      const tts = rt.providers.tts;
      const b = await json<{ texto?: string; ajustes?: unknown }>(req);
      const texto = String(b.texto ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, TRAINING_LIMITS.frase);
      if (texto.length < 3) return send(res, 400, { ok: false, erro: "Escreva uma frase para ouvir." });
      const ctx = rt.tenantContext(t);
      const v = await ctx.voice.get();
      const vozId = v.teste?.vozId ?? (v.clonada ? v.vozId : undefined);
      if (!tts.enabled || !vozId) return send(res, 400, { ok: false, erro: "Grave a sua voz primeiro." });
      const ajustes = cleanTuning(b.ajustes);
      const chave = JSON.stringify([t.id, vozId, texto, ajustes]);
      let out = previews.get(chave);
      if (!out) {
        if (!(await voiceBudget(t.id))) return send(res, 503, { ok: false, erro: VOICE_PAUSED });
        await ctx.voice.reservePreview(texto.length);
        try {
          out = await tts.synthesize(texto, vozId, ajustes);
        } catch (err) {
          await ctx.voice.refund("previa", texto.length);
          log.warn("painel: prévia de voz falhou", { cliente: t.id, erro: (err as Error).message });
          return send(res, 502, { ok: false, erro: "Não consegui gerar a prévia. Ela não foi descontada." });
        }
        if (previews.size >= MAX_PREVIEWS) previews.delete(previews.keys().next().value!);
        previews.set(chave, out);
      }
      return sendAudio(res, out);
    }

    if (sub === "/voz/aprovar") {
      if (t.estado !== "ativo") return send(res, 403, { ok: false, erro: "Conecte o WhatsApp antes." });
      const b = await json<{ ajustes?: unknown }>(req);
      const ctx = rt.tenantContext(t);
      const r = await ctx.voice.approve(cleanTuning(b.ajustes));
      await rt.tenants!.update(t.id, (x) => (x.vozId = r.vozId));
      await removeVoice(r.antiga, r.vozId);
      await ctx.audit.write({ acao: "aprovar_voz", status: "ok", detalhe: "pelo painel" });
      return send(res, 200, { ok: true });
    }

    if (sub === "/voz/descartar") {
      const ctx = rt.tenantContext(t);
      await removeVoice(await ctx.voice.dropDraft());
      return send(res, 200, { ok: true });
    }

    if (sub === "/voz/teste") {
      if (t.estado !== "ativo") return send(res, 403, { ok: false, erro: "Conecte o WhatsApp antes." });
      const tts = rt.providers.tts;
      if (!tts.enabled) return send(res, 400, { ok: false, erro: "Voz indisponível agora." });
      if (!throttle.allow(`teste:${t.id}`, 20, 3_600_000))
        return send(res, 429, { ok: false, erro: "Muitos testes seguidos. Espere um pouco." });
      const b = await json<{ texto?: string }>(req);
      const texto = String(b.texto ?? "")
        .trim()
        .slice(0, 220);
      if (texto.length < 3) return send(res, 400, { ok: false, erro: "Escreva uma frase para testar." });
      const ctx = rt.tenantContext(t);
      await ctx.usage.ensure("tts_caracteres", texto.length);
      const voice = await ctx.voice.current();
      const out = await tts.synthesize(texto, voice, await ctx.voice.tuningFor(voice));
      await ctx.usage.add("tts_caracteres", texto.length);
      return sendAudio(res, out);
    }

    if (sub === "/assinatura/cancelar") {
      const b = await json<{ confirmar?: boolean }>(req);
      if (b.confirmar !== true) return send(res, 400, { ok: false, erro: "Confirme o cancelamento." });
      if (!t.assinaturaId || !c.PROVISIONING_SECRET)
        return send(res, 400, { ok: false, erro: "Não achei a sua assinatura. Fale com o suporte." });
      const corpo = JSON.stringify({
        assinaturaId: t.assinaturaId,
        clienteId: t.clienteId ?? null,
        cliente: t.id,
        em: new Date().toISOString(),
      });
      try {
        const r = await fetch(`${prov.siteUrl()}/api/cancelar-assinatura`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-wvm-signature": signBody(corpo, c.PROVISIONING_SECRET) },
          body: corpo,
          signal: AbortSignal.timeout(15_000),
        });
        if (!r.ok) throw new Error(`site respondeu ${r.status}`);
      } catch (err) {
        log.warn("painel: cancelamento falhou", { cliente: t.id, erro: (err as Error).message });
        return send(res, 502, { ok: false, erro: "Não consegui cancelar agora. Tente de novo ou fale com o suporte." });
      }
      await prov.notifyOperator("Cancelamento pelo painel", [
        `${t.nome ?? t.id} (${maskEmail(t.email) ?? "sem e-mail"}) cancelou.`,
      ]);
      return send(res, 200, { ok: true });
    }

    return send(res, 404, { ok: false, erro: "não encontrado" });
  }

  async function route(req: IncomingMessage, res: ServerResponse, path: string, url: URL): Promise<boolean> {
    if (path !== "/api/painel" && !path.startsWith("/api/painel/")) return false;
    cors(req, res);
    if (req.method === "OPTIONS") {
      res.writeHead(204).end();
      return true;
    }
    try {
      await handle(req, res, path, url);
    } catch (err) {
      if (err instanceof UserFacingError) send(res, 400, { ok: false, erro: err.message });
      else throw err;
    }
    return true;
  }

  return { route, currentTenant, startSession };
}
