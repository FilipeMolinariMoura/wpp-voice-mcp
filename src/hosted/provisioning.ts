import { createHmac, timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import { z } from "zod";
import type { Config } from "../config.js";
import type { WhatsAppProvider } from "../providers/whatsapp/types.js";
import { JsonStore } from "../util/store.js";
import { request } from "../http-client.js";
import { normalizePhone, formatPhone } from "../domain/phone.js";
import { log, maskPhone } from "../logger.js";
import { type TenantRegistry, type Tenant } from "./tenants.js";
import { avisoOperador, boasVindas, cancelamento, cobrancaAtraso, conectorPronto } from "./templates.js";
import { type Mailer, emailAtraso, emailBoasVindas, emailCancelado, emailOperador, emailPronto } from "./email.js";
import type { SessionStore } from "./sessions.js";

/**
 * Confere a assinatura do evento vindo da landing (landing/api/_lib/provisionamento.js):
 *   X-WVM-Signature: t=<unix seg>,v1=<hex HMAC-SHA256(segredo, `${t}.${corpo}`)>
 * Janela de 5 minutos contra repetição; o id do evento ainda é guardado para idempotência.
 */
export function verifySignature(
  rawBody: string,
  header: string | undefined,
  secret: string,
  now = Math.floor(Date.now() / 1000),
  toleranceSec = 300,
): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const t = Number(parts.t);
  const v1 = parts.v1 ?? "";
  if (!Number.isInteger(t) || !/^[0-9a-f]{64}$/.test(v1)) return false;
  if (Math.abs(now - t) > toleranceSec) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest();
  return timingSafeEqual(expected, Buffer.from(v1, "hex"));
}

export function signBody(body: string, secret: string, t = Math.floor(Date.now() / 1000)): string {
  return `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
}

export const ProvisioningEvent = z.object({
  versao: z.number().optional(),
  id: z.string().min(1).max(200),
  evento: z.string(),
  acao: z.enum(["ativar", "atrasar", "desativar"]),
  status: z.string().optional(),
  ocorridoEm: z.string().nullable().optional(),
  cliente: z
    .object({
      asaasId: z.string().nullable().optional(),
      nome: z.string().nullable().optional(),
      email: z.string().nullable().optional(),
      telefone: z.string().nullable().optional(),
    })
    .partial()
    .default({}),
  assinatura: z
    .object({ id: z.string().nullable().optional(), valor: z.number().nullable().optional() })
    .partial()
    .default({}),
  pagamento: z.object({ invoiceUrl: z.string().nullable().optional() }).partial().nullable().optional(),
});
export type ProvisioningEvent = z.infer<typeof ProvisioningEvent>;

export interface ActivationResult {
  tenant: Tenant;
  token: string;
  url: string;
  mensagem: string;
}

export class ProvisioningService {
  private readonly events: JsonStore<{ ids: string[] }>;
  constructor(
    private readonly config: Config,
    readonly tenants: TenantRegistry,
    private readonly wa: WhatsAppProvider,
    private readonly fetchImpl: typeof fetch = fetch,
    readonly mailer?: Mailer,
    readonly sessions?: SessionStore,
  ) {
    this.events = new JsonStore(join(config.DATA_DIR, "hosted", "eventos.json"), () => ({ ids: [] }));
  }

  connectorUrl(token: string): string {
    return `${this.config.PUBLIC_URL!.replace(/\/+$/, "")}/mcp/${token}`;
  }

  /** Endereço do painel do cliente. */
  panelUrl(): string {
    if (this.config.PANEL_URL) return this.config.PANEL_URL.replace(/\/+$/, "");
    if (this.config.SITE_URL) return `${this.config.SITE_URL.replace(/\/+$/, "")}/painel`;
    return `${this.config.PUBLIC_URL!.replace(/\/+$/, "")}/painel`;
  }

  siteUrl(): string {
    return (this.config.SITE_URL ?? "https://wpp.prismax.tech").replace(/\/+$/, "");
  }

  /** Link de entrada direta no painel (uso único), para mandar por e-mail. */
  async loginUrl(tenantId: string, ttlMs?: number): Promise<string> {
    if (!this.sessions) return this.panelUrl();
    const token = await this.sessions.issueLink(tenantId, ttlMs);
    return `${this.config.PUBLIC_URL!.replace(/\/+$/, "")}/api/painel/entrar/link?t=${token}`;
  }

  /** E-mail ao cliente. Devolve se saiu. */
  async emailClient(t: Tenant, mail: { subject: string; html: string; text: string }): Promise<boolean> {
    if (!t.email || !this.mailer?.enabled) return false;
    return this.mailer.send({ to: t.email, ...mail });
  }

  /** Avisa o operador (OWNER_PHONE via ADMIN_INSTANCE) e o webhook genérico, se houver. */
  async notifyOperator(titulo: string, linhas: string[]): Promise<void> {
    const text = avisoOperador({ titulo, linhas });
    if (this.config.ADMIN_INSTANCE && this.config.OWNER_PHONE && !this.config.DRY_RUN) {
      try {
        await this.wa.sendText({ name: this.config.ADMIN_INSTANCE }, this.config.OWNER_PHONE, text);
      } catch (err) {
        log.warn("aviso ao operador falhou", { erro: (err as Error).message });
      }
    }
    if (this.config.NOTIFY_WEBHOOK_URL) {
      const body = JSON.stringify({ titulo, linhas, em: new Date().toISOString() });
      const headers: Record<string, string> = {};
      if (this.config.PROVISIONING_SECRET) headers["x-wvm-signature"] = signBody(body, this.config.PROVISIONING_SECRET);
      try {
        await request("Webhook de avisos", this.config.NOTIFY_WEBHOOK_URL, {
          method: "POST",
          headers: { "content-type": "application/json", ...headers },
          body,
          timeoutMs: 5000,
          retries: 1,
        });
      } catch (err) {
        log.warn("webhook de avisos falhou", { erro: (err as Error).message });
      }
    }
    if (this.config.OPERATOR_EMAIL && this.mailer?.enabled)
      await this.mailer.send({ to: this.config.OPERATOR_EMAIL, ...emailOperador({ titulo, linhas }) });
    log.info("aviso ao operador", { titulo });
  }

  /** Mensagem para o cliente, pela instância administrativa. */
  async messageClient(t: Tenant, text: string): Promise<boolean> {
    if (!t.telefone || !this.config.ADMIN_INSTANCE || this.config.DRY_RUN) return false;
    try {
      await this.wa.sendText({ name: this.config.ADMIN_INSTANCE }, t.telefone, text);
      return true;
    } catch (err) {
      log.warn("mensagem ao cliente falhou", { cliente: t.id, erro: (err as Error).message });
      return false;
    }
  }

  async handleEvent(
    evt: ProvisioningEvent,
  ): Promise<{ ok: true; cliente?: string; estado?: string; ignorado?: string }> {
    const fresh = await this.events.update((d) => {
      if (d.ids.includes(evt.id)) return false;
      d.ids.push(evt.id);
      if (d.ids.length > 5000) d.ids = d.ids.slice(-5000);
      return true;
    });
    if (!fresh) return { ok: true, ignorado: "evento repetido" };

    let t = await this.tenants.findBySubscription(evt.assinatura?.id, evt.cliente?.asaasId);
    const phone = evt.cliente?.telefone ? (normalizePhone(evt.cliente.telefone) ?? undefined) : undefined;

    if (evt.acao === "ativar") {
      if (!t) {
        t = await this.tenants.create(
          {
            nome: evt.cliente?.nome ?? undefined,
            email: evt.cliente?.email ?? undefined,
            telefone: phone,
            assinaturaId: evt.assinatura?.id ?? undefined,
            clienteId: evt.cliente?.asaasId ?? undefined,
          },
          `pagamento confirmado (${evt.evento})`,
        );
        t = await this.tenants.transition(t.id, "aguardando_instancia", "aguardando criação da instância");
        const welcomed = await this.emailClient(t, emailBoasVindas({ nome: t.nome, link: await this.loginUrl(t.id) }));
        await this.notifyOperator("Novo cliente pago", [
          `Cliente: ${t.nome ?? "(sem nome)"} · ${t.telefone ? formatPhone(t.telefone) : "sem telefone"} · ${t.email ?? "sem e-mail"}`,
          `Id: ${t.id}`,
          welcomed
            ? "Boas-vindas enviadas por e-mail: o cliente conecta sozinho pelo painel."
            : `Não consegui mandar o e-mail. Link do painel: ${this.panelUrl()}`,
        ]);
        if (this.config.AUTO_PROVISION)
          await this.autoProvision(t.id).catch((err) =>
            log.warn("auto provisionamento falhou", { cliente: t!.id, erro: (err as Error).message }),
          );
      } else if (t.estado === "suspenso" || t.estado === "desativado") {
        const next = t.tokenHash && t.instancia ? "ativo" : t.instancia ? "aguardando_conexao" : "aguardando_instancia";
        t = await this.tenants.transition(t.id, next, `pagamento regularizado (${evt.evento})`);
        await this.notifyOperator("Cliente reativado", [`${t.nome ?? t.id} voltou para "${next}".`]);
      }
      return { ok: true, cliente: t.id, estado: (await this.tenants.get(t.id)).estado };
    }

    if (!t) return { ok: true, ignorado: "cliente desconhecido" };
    if (evt.acao === "atrasar") {
      if (t.estado === "desativado") return { ok: true, cliente: t.id, estado: t.estado };
      t = await this.tenants.transition(t.id, "suspenso", "inadimplente");
      const text = cobrancaAtraso({ nome: t.nome, linkFatura: evt.pagamento?.invoiceUrl ?? undefined });
      const sent =
        (await this.emailClient(
          t,
          emailAtraso({ nome: t.nome, fatura: evt.pagamento?.invoiceUrl ?? undefined, painel: this.panelUrl() }),
        )) || (this.config.AUTO_PROVISION ? await this.messageClient(t, text) : false);
      await this.notifyOperator("Pagamento em atraso", [
        `${t.nome ?? t.id}: conector suspenso.`,
        sent ? "Aviso enviado ao cliente." : `Mensagem sugerida:\n${text}`,
      ]);
      return { ok: true, cliente: t.id, estado: t.estado };
    }
    t = await this.tenants.transition(t.id, "desativado", `cancelado (${evt.evento})`);
    const text = cancelamento({ nome: t.nome });
    const sent =
      (await this.emailClient(t, emailCancelado({ nome: t.nome, assinar: `${this.siteUrl()}/assinar` }))) ||
      (this.config.AUTO_PROVISION ? await this.messageClient(t, text) : false);
    await this.sessions?.destroyAll(t.id);
    await this.notifyOperator("Assinatura cancelada", [
      `${t.nome ?? t.id}: conector desligado.`,
      sent ? "Aviso enviado ao cliente." : `Mensagem sugerida:\n${text}`,
    ]);
    return { ok: true, cliente: t.id, estado: t.estado };
  }

  /** Garante a instância do cliente (cria e liga o webhook na primeira vez). Não pede pareamento. */
  async prepareInstance(id: string): Promise<Tenant> {
    let t = await this.tenants.get(id);
    if (!t.instancia) {
      const created = await this.wa.createInstance(`wvm-${t.id}`, t.telefone);
      t = await this.tenants.update(id, (x) => {
        x.instancia = created.name;
        if (created.token) x.instanciaToken = created.token;
      });
      if (this.config.PUBLIC_URL) {
        try {
          await this.wa.setWebhook(
            { name: t.instancia!, token: t.instanciaToken },
            `${this.config.PUBLIC_URL.replace(/\/+$/, "")}/webhook/whatsapp/${t.id}.${t.webhookSegredo}`,
          );
        } catch (err) {
          log.warn("não consegui ligar o webhook da instância", { cliente: t.id, erro: (err as Error).message });
        }
      }
    }
    if (t.estado === "pago") t = await this.tenants.transition(id, "aguardando_instancia", "preparando a instância");
    if (t.estado === "aguardando_instancia")
      t = await this.tenants.transition(id, "aguardando_conexao", "instância pronta, aguardando o QR Code");
    return t;
  }

  /** QR Code (ou código de pareamento, se vier o telefone) para o painel. */
  async connectFor(id: string, phone?: string) {
    const t = await this.prepareInstance(id);
    const tel = phone ? (normalizePhone(phone) ?? undefined) : undefined;
    return this.wa.connect({ name: t.instancia!, token: t.instanciaToken }, tel);
  }

  /** Confere a conexão; se o WhatsApp acabou de conectar, ativa o conector e avisa o cliente. */
  async syncConnection(id: string): Promise<{ tenant: Tenant; whatsapp: string; ativou: boolean }> {
    let t = await this.tenants.get(id);
    if (!t.instancia) return { tenant: t, whatsapp: "sem_instancia", ativou: false };
    const state = await this.wa.connectionState({ name: t.instancia, token: t.instanciaToken });
    let ativou = false;
    if (state === "conectado" && t.estado === "aguardando_conexao") {
      t = (await this.activate(id)).tenant;
      ativou = true;
      await this.emailClient(t, emailPronto({ nome: t.nome, painel: this.panelUrl() }));
      await this.notifyOperator("Cliente ativo", [`${t.nome ?? t.id} conectou o WhatsApp pelo painel.`]);
    }
    return { tenant: t, whatsapp: state, ativou };
  }

  /** Cria a instância na Evolution, liga o webhook e devolve o código de pareamento. */
  async createInstance(id: string): Promise<{ tenant: Tenant; codigo?: string; mensagem: string }> {
    let t = await this.tenants.get(id);
    if (!t.instancia) {
      const name = `wvm-${t.id}`;
      const created = await this.wa.createInstance(name, t.telefone);
      t = await this.tenants.update(id, (x) => {
        x.instancia = created.name;
        if (created.token) x.instanciaToken = created.token;
      });
    }
    if (this.config.PUBLIC_URL) {
      try {
        await this.wa.setWebhook(
          { name: t.instancia!, token: t.instanciaToken },
          `${this.config.PUBLIC_URL.replace(/\/+$/, "")}/webhook/whatsapp/${t.id}.${t.webhookSegredo}`,
        );
      } catch (err) {
        log.warn("não consegui ligar o webhook da instância", { cliente: t.id, erro: (err as Error).message });
      }
    }
    const pair = await this.pairingCode(id);
    return pair;
  }

  async pairingCode(id: string, phone?: string): Promise<{ tenant: Tenant; codigo?: string; mensagem: string }> {
    let t = await this.tenants.get(id);
    if (!t.instancia) throw new Error(`O cliente ${id} ainda não tem instância. Rode criar-instancia antes.`);
    const tel = phone ? (normalizePhone(phone) ?? undefined) : t.telefone;
    const r = await this.wa.connect({ name: t.instancia, token: t.instanciaToken }, tel);
    if (t.estado !== "aguardando_conexao" && t.estado !== "ativo")
      t = await this.tenants.transition(id, "aguardando_conexao", "código de pareamento gerado");
    const mensagem = boasVindas({ nome: t.nome, codigo: r.pairingCode, telefone: tel ? formatPhone(tel) : undefined });
    return { tenant: t, codigo: r.pairingCode, mensagem };
  }

  async activate(id: string): Promise<ActivationResult> {
    let t = await this.tenants.get(id);
    if (!t.instancia) throw new Error(`O cliente ${id} ainda não tem instância.`);
    const token = await this.tenants.issueToken(id);
    t = await this.tenants.transition(id, "ativo", "conector ativado");
    const url = this.connectorUrl(token);
    const guia = "https://github.com/FilipeMolinariMoura/wpp-voice-mcp/blob/main/docs/assistentes.md";
    return { tenant: t, token, url, mensagem: conectorPronto({ nome: t.nome, url, guia }) };
  }

  /** AUTO_PROVISION=true: cria a instância e manda as boas-vindas com o código. */
  async autoProvision(id: string): Promise<void> {
    const r = await this.createInstance(id);
    const sent = await this.messageClient(r.tenant, r.mensagem);
    await this.notifyOperator("Instância criada", [
      `${r.tenant.nome ?? r.tenant.id}: instância ${r.tenant.instancia}.`,
      sent
        ? "Boas-vindas com código enviadas ao cliente."
        : `Não consegui mandar ao cliente${r.tenant.telefone ? ` (${maskPhone(r.tenant.telefone)})` : ""}. Envie você:\n${r.mensagem}`,
    ]);
  }

  /** AUTO_PROVISION=true: quem conectou o WhatsApp recebe o conector pronto. */
  async checkPendingConnections(): Promise<number> {
    let activated = 0;
    for (const t of await this.tenants.list()) {
      if (t.estado !== "aguardando_conexao" || !t.instancia) continue;
      try {
        if ((await this.syncConnection(t.id)).ativou) activated++;
      } catch (err) {
        log.warn("conferência de conexão falhou", { cliente: t.id, erro: (err as Error).message });
      }
    }
    return activated;
  }
}
