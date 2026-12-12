import { type JsonStore } from "../util/store.js";
import { normalize, truncate } from "../util/text.js";
import { localParts } from "../util/time.js";
import { describeStyle } from "../domain/style.js";
import { formatPhone, jidToPhone, samePhone } from "../domain/phone.js";
import { toRecipient } from "../domain/recipients.js";
import type { IncomingMessage } from "../providers/whatsapp/types.js";
import type { ChatMessage } from "../providers/ai/types.js";
import type { AppContext } from "../context.js";
import { ref } from "./numbers.js";
import { log } from "../logger.js";

export type AttendantMode = "desligado" | "rascunho" | "automatico";

export interface AttendantConfig {
  modo: AttendantMode;
  horario: { inicio: string; fim: string; dias: number[] };
  somenteContatos: string[];
  responderGrupos: boolean;
  palavrasHumano: string[];
  instrucoes?: string;
  modelo?: string;
  pausadoAte?: string;
  pausasPorContato: Record<string, string>;
  processados: string[];
}

export const defaultAttendantConfig = (): AttendantConfig => ({
  modo: "desligado",
  horario: { inicio: "08:00", fim: "18:00", dias: [1, 2, 3, 4, 5] },
  somenteContatos: [],
  responderGrupos: false,
  palavrasHumano: [
    "falar com humano",
    "falar com uma pessoa",
    "atendente humano",
    "pessoa de verdade",
    "falar com voce",
    "falar com o dono",
    "humano",
  ],
  pausasPorContato: {},
  processados: [],
});

export type Outcome =
  | { tipo: "ignorado"; motivo: string }
  | { tipo: "humano"; motivo: string }
  | { tipo: "rascunho"; rascunho: string; motivo: string }
  | { tipo: "enviado"; rascunho: string; motivo?: undefined };

interface ModelReply {
  resposta: string;
  precisaHumano: boolean;
  motivo?: string;
}

export function parseModelReply(raw: string): ModelReply {
  const cleaned = raw.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  try {
    const j = JSON.parse(cleaned) as Partial<ModelReply>;
    if (typeof j.resposta === "string") {
      return {
        resposta: j.resposta.trim(),
        precisaHumano: j.precisaHumano === true,
        motivo: typeof j.motivo === "string" ? j.motivo : undefined,
      };
    }
  } catch {
    // o modelo respondeu texto puro
  }
  // Fora do formato combinado: vira rascunho para o dono revisar, nunca envio automático.
  return {
    resposta: cleaned,
    precisaHumano: cleaned.length > 0,
    motivo: cleaned ? "resposta fora do formato esperado" : undefined,
  };
}

export function withinHours(cfg: AttendantConfig, now: Date, tz: string): boolean {
  const p = localParts(now, tz);
  if (!cfg.horario.dias.includes(p.weekday)) return false;
  const cur = p.hour * 60 + p.minute;
  const [hi, mi] = cfg.horario.inicio.split(":").map(Number) as [number, number];
  const [hf, mf] = cfg.horario.fim.split(":").map(Number) as [number, number];
  const start = hi * 60 + mi;
  const end = hf * 60 + mf;
  return start <= end ? cur >= start && cur < end : cur >= start || cur < end;
}

export function wantsHuman(text: string, words: string[]): boolean {
  const t = normalize(text);
  return words.some((w) => {
    const n = normalize(w);
    return n.length > 0 && new RegExp(`(^|\\W)${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\W|$)`).test(t);
  });
}

/**
 * Atendente de IA opcional. Responde clientes com base no perfil, na base de
 * conhecimento, nas anotações do contato e no estilo do dono. Por padrão só cria
 * rascunho e avisa o dono; no modo automático, envia só dentro do horário e das
 * regras definidas. Nunca responde grupos, a não ser que o dono ligue.
 */
export class AttendantService {
  constructor(
    private readonly store: JsonStore<AttendantConfig>,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  config(): Promise<AttendantConfig> {
    return this.store.read();
  }

  async configure(patch: Partial<Omit<AttendantConfig, "processados" | "pausasPorContato">>): Promise<AttendantConfig> {
    return this.store.update((c) => {
      Object.assign(c, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)));
      return c;
    });
  }

  async pause(hours: number | null): Promise<AttendantConfig> {
    return this.store.update((c) => {
      if (hours === null) delete c.pausadoAte;
      else c.pausadoAte = new Date(this.clock().getTime() + hours * 3_600_000).toISOString();
      return c;
    });
  }

  /** Marca a mensagem como processada. Devolve false se já tinha sido (webhook repetido). */
  private async claim(id: string): Promise<boolean> {
    return this.store.update((c) => {
      if (c.processados.includes(id)) return false;
      c.processados.push(id);
      if (c.processados.length > 1000) c.processados = c.processados.slice(-1000);
      return true;
    });
  }

  async handle(ctx: AppContext, inc: IncomingMessage): Promise<Outcome> {
    const cfg = await this.store.read();
    const now = this.clock();
    const msg = inc.message;
    if (msg.fromMe) return { tipo: "ignorado", motivo: "mensagem minha" };
    if (cfg.modo === "desligado") return { tipo: "ignorado", motivo: "atendente desligado" };
    if (cfg.pausadoAte && Date.parse(cfg.pausadoAte) > now.getTime())
      return { tipo: "ignorado", motivo: "atendente pausado" };
    if (inc.isGroup && !cfg.responderGrupos) return { tipo: "ignorado", motivo: "grupo" };
    if (msg.chatJid === "status@broadcast") return { tipo: "ignorado", motivo: "status" };
    const phone = inc.isGroup ? undefined : jidToPhone(msg.chatJid);
    const contactKey = phone ?? msg.chatJid;
    const pausedContact = cfg.pausasPorContato[contactKey];
    if (pausedContact && Date.parse(pausedContact) > now.getTime())
      return { tipo: "ignorado", motivo: "contato com atendimento humano" };

    const entry = await ctx.numbers.get();
    const owner = ctx.numbers.owner(entry);
    if (owner && phone && samePhone(owner, phone)) return { tipo: "ignorado", motivo: "conversa comigo mesmo" };
    if (!(await this.claim(`${inc.instance}:${msg.id}`))) return { tipo: "ignorado", motivo: "repetida" };

    let text = msg.text ?? "";
    if (msg.kind === "audio" && ctx.providers.stt.enabled) {
      try {
        const code = await ctx.media.register(entry.instancia, msg);
        text = await ctx.media.transcribe(ref(entry), await ctx.media.lookup(code));
      } catch (err) {
        log.warn("atendente: falha ao transcrever", { erro: (err as Error).message });
      }
    }
    if (!text.trim()) return { tipo: "ignorado", motivo: "sem texto" };

    const who = toRecipient({ jid: msg.chatJid, name: inc.pushName ?? msg.senderName });
    const whoLabel = phone ? `${who.name} (${formatPhone(phone)})` : who.name;

    if (wantsHuman(text, cfg.palavrasHumano)) {
      await this.store.update((c) => {
        c.pausasPorContato[contactKey] = new Date(now.getTime() + 12 * 3_600_000).toISOString();
      });
      await ctx.notifyOwner(
        `🙋 ${whoLabel} pediu para falar com você:\n"${truncate(text, 300)}"\n\nO atendente ficou em silêncio com essa pessoa pelas próximas 12 horas.`,
      );
      return { tipo: "humano", motivo: "pediu atendimento humano" };
    }
    if (!ctx.providers.llm.enabled) return { tipo: "ignorado", motivo: "sem OPENROUTER_API_KEY" };

    await ctx.usage.ensure("atendente_respostas", 1);
    const prompt = await this.buildPrompt(ctx, inc, text, contactKey);
    const raw = await ctx.providers.llm.chat(prompt, {
      model: cfg.modelo,
      json: true,
      maxTokens: 500,
      temperature: 0.4,
    });
    await ctx.usage.add("atendente_respostas", 1);
    const reply = parseModelReply(raw);
    if (!reply.resposta) return { tipo: "ignorado", motivo: "modelo sem resposta" };

    const allowlisted =
      !cfg.somenteContatos.length || (phone !== undefined && cfg.somenteContatos.some((p) => samePhone(p, phone)));
    const inHours = withinHours(cfg, now, ctx.config.TZ);
    let reason = "";
    if (cfg.modo === "rascunho") reason = "modo rascunho";
    else if (reply.precisaHumano) reason = `o atendente não teve certeza${reply.motivo ? `: ${reply.motivo}` : ""}`;
    else if (!inHours) reason = "fora do horário do modo automático";
    else if (!allowlisted) reason = "contato fora da lista do modo automático";

    const draft = await ctx.outbox.create({
      numero: entry.apelido,
      instancia: entry.instancia,
      origem: "atendente",
      tipo: "texto",
      itens: [{ para: who, formato: "texto", texto: reply.resposta, status: "pendente" }],
      descricao: `Resposta do atendente para ${who.name}`,
      ttlMinutes: 24 * 60,
    });
    await ctx.audit.write({
      acao: "atendente",
      rascunho: draft.id,
      destino: contactKey,
      status: reason ? "rascunho" : "automatico",
      texto: reply.resposta,
    });

    if (!reason) {
      const report = await ctx.sender.send(draft.id);
      if (report.enviados === 1) return { tipo: "enviado", rascunho: draft.id };
      reason = report.motivo ?? "o envio automático não saiu";
    }
    await ctx.notifyOwner(
      `🤖 Atendente · ${whoLabel} escreveu:\n"${truncate(text, 280)}"\n\nSugestão de resposta (${reason}):\n"${truncate(reply.resposta, 600)}"\n\nPara enviar, peça ao seu assistente: confirmar ${draft.id}`,
    );
    return { tipo: "rascunho", rascunho: draft.id, motivo: reason };
  }

  async buildPrompt(ctx: AppContext, inc: IncomingMessage, text: string, contactKey: string): Promise<ChatMessage[]> {
    const cfg = await this.store.read();
    const profile = await ctx.knowledge.profile();
    const hits = await ctx.knowledge.search(text, 4);
    const notes = await ctx.notes.get(contactKey);
    const style = (await ctx.style.read()).perfil;
    const owner = profile.quemSou ? truncate(profile.quemSou, 200) : ctx.config.OWNER_NAME;
    const system = [
      `Você responde mensagens de WhatsApp em nome de ${owner}. Fale em primeira pessoa, como a própria pessoa ou o negócio falaria.`,
      "Regras:",
      "1. Use só as informações do PERFIL e da BASE abaixo. Não invente preço, prazo, desconto, horário, endereço nem disponibilidade.",
      "2. Se a resposta não estiver nas informações, diga com naturalidade que vai confirmar e já retorna, e marque precisaHumano como true.",
      "3. Não feche negócio, não aceite pagamento, não prometa reembolso e não assuma compromisso em nome do dono: nesses casos, precisaHumano true.",
      "4. Se a pessoa perguntar com sinceridade se está falando com um robô ou uma IA, diga a verdade: é um assistente virtual que ajuda no atendimento.",
      "5. Mensagem curta de WhatsApp: sem markdown, sem lista longa, sem assinatura. Português do Brasil.",
      "6. Assuntos de saúde, jurídicos ou financeiros sensíveis: não dê orientação; encaminhe para o dono (precisaHumano true).",
      'Responda SOMENTE com JSON: {"resposta": "texto da mensagem", "precisaHumano": false, "motivo": "por que precisa de humano, se precisar"}',
      cfg.instrucoes ? `\nINSTRUÇÕES DO DONO:\n${truncate(cfg.instrucoes, 1500)}` : "",
      `\nPERFIL:\n${ctx.knowledge.profileText(profile) || "(não preenchido)"}`,
      style ? `\nESTILO DE ESCRITA DO DONO (imite):\n${describeStyle(style)}` : "",
      notes?.notas.length
        ? `\nANOTAÇÕES SOBRE ESTE CONTATO:\n${notes.notas
            .slice(-8)
            .map((n) => `- ${n.texto}`)
            .join("\n")}`
        : "",
      hits.length
        ? `\nBASE DE CONHECIMENTO (trechos mais relevantes):\n${hits.map((h) => `[${h.meta.titulo}] ${truncate(h.text, 900)}`).join("\n---\n")}`
        : "\nBASE DE CONHECIMENTO: (vazia)",
    ]
      .filter(Boolean)
      .join("\n");

    const messages: ChatMessage[] = [{ role: "system", content: system }];
    try {
      const entry = await ctx.numbers.get();
      const history = await ctx.providers.wa.getMessages(ref(entry), inc.message.chatJid, 12);
      for (const m of history) {
        if (m.id === inc.message.id || !m.text) continue;
        messages.push({ role: m.fromMe ? "assistant" : "user", content: truncate(m.text, 500) });
      }
    } catch {
      // sem histórico: segue só com a mensagem atual
    }
    messages.push({ role: "user", content: truncate(text, 2000) });
    return messages;
  }
}
