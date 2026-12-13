import { requestJson } from "../../http-client.js";
import { isGroupJid } from "../../domain/phone.js";
import { obj, parseUazapiMessage, str, num } from "./parse.js";
import type {
  Chat,
  ConnectionState,
  ConnectResult,
  Contact,
  IncomingMessage,
  InstanceRef,
  MediaPayload,
  MediaToSend,
  SendResult,
  WaMessage,
  WhatsAppProvider,
} from "./types.js";

/**
 * uazapi (serviço pago). Cabeçalho `token` para a instância, `admintoken` para criar.
 * Conferidos: /send/text, /send/media, /chat/find, /message/download, /instance/init,
 * /instance/connect, /instance/status, /contacts, /chat/check, /message/markread.
 * NÃO conferidos na documentação pública (marcados abaixo): corpo e resposta de
 * /message/find, campos do evento "messages" do webhook e o formato de /webhook.
 */
export class UazapiProvider implements WhatsAppProvider {
  readonly name = "uazapi" as const;
  constructor(
    private readonly baseUrl: string,
    private readonly adminToken?: string,
  ) {}

  private call<T>(
    inst: InstanceRef | null,
    method: "GET" | "POST" | "DELETE",
    path: string,
    json?: unknown,
    timeoutMs?: number,
  ): Promise<T> {
    const headers: Record<string, string> = {};
    if (inst) {
      if (!inst.token) throw new Error(`A instância "${inst.name}" não tem token da uazapi. Veja WHATSAPP_NUMBERS.`);
      headers.token = inst.token;
    } else if (this.adminToken) headers.admintoken = this.adminToken;
    return requestJson<T>("uazapi", `${this.baseUrl.replace(/\/+$/, "")}${path}`, {
      method,
      headers,
      json,
      timeoutMs,
      retries: method === "GET" ? 2 : 0,
    });
  }

  private num(to: string): string {
    return isGroupJid(to) ? to : to.replace(/@.*/, "");
  }

  async sendText(
    inst: InstanceRef,
    to: string,
    text: string,
    opts: { delayMs?: number; quotedId?: string } = {},
  ): Promise<SendResult> {
    const body: Record<string, unknown> = { number: this.num(to), text };
    if (opts.delayMs) body.delay = opts.delayMs;
    if (opts.quotedId) body.replyid = opts.quotedId; // nome do campo não conferido
    const r = await this.call<Record<string, unknown>>(inst, "POST", "/send/text", body, 60_000);
    return { id: str(r.messageid) ?? str(r.id) };
  }

  async sendAudio(inst: InstanceRef, to: string, audio: string, opts: { delayMs?: number } = {}): Promise<SendResult> {
    return this.sendMedia(inst, { to, kind: "audio", media: audio, delayMs: opts.delayMs });
  }

  async sendMedia(inst: InstanceRef, m: MediaToSend): Promise<SendResult> {
    const type = m.kind === "audio" ? "ptt" : m.kind;
    const body: Record<string, unknown> = { number: this.num(m.to), type, file: m.media };
    if (m.caption) body.caption = m.caption;
    if (m.fileName) body.docName = m.fileName; // nome do campo não conferido
    if (m.delayMs) body.delay = m.delayMs;
    const r = await this.call<Record<string, unknown>>(inst, "POST", "/send/media", body, 120_000);
    return { id: str(r.messageid) ?? str(r.id) };
  }

  async sendPresence(inst: InstanceRef, to: string, presence: "composing" | "recording", ms: number): Promise<void> {
    // A uazapi mostra "digitando" pelo campo delay do próprio envio. Presença avulsa não conferida.
    void inst;
    void to;
    void presence;
    void ms;
  }

  async listChats(inst: InstanceRef, limit: number): Promise<Chat[]> {
    const r = await this.call<Record<string, unknown>>(inst, "POST", "/chat/find", {
      operator: "AND",
      sort: "-wa_lastMsgTimestamp",
      limit,
      offset: 0,
    });
    const arr = Array.isArray(r.chats) ? r.chats : Array.isArray(r) ? (r as unknown[]) : [];
    return arr
      .map((raw): Chat | null => {
        const c = obj(raw);
        const jid = str(c.wa_chatid) ?? str(c.id);
        if (!jid) return null;
        const ts = num(c.wa_lastMsgTimestamp);
        return {
          jid,
          name: str(c.wa_contactName) ?? str(c.wa_name) ?? str(c.name),
          isGroup: c.wa_isGroup === true || isGroupJid(jid),
          lastMessageAt: ts ? (ts > 1e12 ? Math.floor(ts / 1000) : ts) : undefined,
          unread: num(c.wa_unreadCount),
        };
      })
      .filter((c): c is Chat => c !== null);
  }

  async findContacts(inst: InstanceRef): Promise<Contact[]> {
    const r = await this.call<unknown>(inst, "GET", "/contacts");
    const arr = Array.isArray(r) ? r : Array.isArray(obj(r).contacts) ? (obj(r).contacts as unknown[]) : [];
    return arr
      .map((raw): Contact | null => {
        const c = obj(raw);
        const jid = str(c.jid) ?? str(c.id);
        return jid ? { jid, name: str(c.contactName) ?? str(c.contact_name) ?? str(c.name) } : null;
      })
      .filter((c): c is Contact => c !== null);
  }

  async getMessages(inst: InstanceRef, chatJid: string, limit: number): Promise<WaMessage[]> {
    // NÃO CONFERIDO: corpo {chatid, limit} e resposta {messages: [...]}.
    const r = await this.call<Record<string, unknown>>(inst, "POST", "/message/find", { chatid: chatJid, limit });
    const arr = Array.isArray(r.messages) ? r.messages : Array.isArray(r) ? (r as unknown[]) : [];
    return arr
      .map(parseUazapiMessage)
      .filter((m): m is WaMessage => m !== null)
      .sort((a, b) => a.timestamp - b.timestamp)
      .slice(-limit);
  }

  async downloadMedia(inst: InstanceRef, messageId: string): Promise<MediaPayload> {
    // NÃO CONFERIDO: o pedido de base64 (return_base64) e os nomes dos campos da resposta.
    const r = await this.call<Record<string, unknown>>(
      inst,
      "POST",
      "/message/download",
      { id: messageId, return_base64: true },
      90_000,
    );
    const base64 = str(r.base64Data) ?? str(r.base64);
    if (!base64) throw new Error("A uazapi não devolveu o conteúdo da mídia em base64.");
    return { base64, mimetype: str(r.mimetype) ?? "application/octet-stream", fileName: str(r.fileName) };
  }

  async connectionState(inst: InstanceRef): Promise<ConnectionState> {
    try {
      const r = await this.call<Record<string, unknown>>(inst, "GET", "/instance/status");
      const s = (str(obj(r.instance).status) ?? str(r.status) ?? "").toLowerCase();
      if (s === "connected" || s === "open") return "conectado";
      if (s === "connecting") return "conectando";
      if (s === "disconnected" || s === "close") return "desconectado";
      return "desconhecido";
    } catch {
      return "desconhecido";
    }
  }

  async connect(inst: InstanceRef, phone?: string): Promise<ConnectResult> {
    const r = await this.call<Record<string, unknown>>(inst, "POST", "/instance/connect", phone ? { phone } : {});
    const i = obj(r.instance);
    const qr = str(i.qrcode) ?? str(r.qrcode);
    return {
      pairingCode: str(i.paircode) ?? str(r.paircode),
      qrImageBase64: qr?.startsWith("data:") ? qr.replace(/^data:image\/\w+;base64,/, "") : undefined,
      qrCode: qr && !qr.startsWith("data:") ? qr : undefined,
    };
  }

  async createInstance(name: string): Promise<{ name: string; token?: string }> {
    const r = await this.call<Record<string, unknown>>(null, "POST", "/instance/init", { name });
    return { name, token: str(r.token) ?? str(obj(r.instance).token) };
  }

  async disconnect(inst: InstanceRef): Promise<void> {
    await this.call(inst, "POST", "/instance/disconnect", {});
  }

  async setWebhook(inst: InstanceRef, url: string): Promise<void> {
    // Campos conferidos no guia: enabled, url, events, excludeMessages.
    await this.call(inst, "POST", "/webhook", {
      enabled: true,
      url,
      events: ["messages"],
      excludeMessages: ["wasSentByApi"],
    });
  }

  parseWebhook(body: unknown): IncomingMessage[] {
    const b = obj(body);
    if ((str(b.EventType) ?? "").toLowerCase() !== "messages") return [];
    const msg = parseUazapiMessage(b.message);
    if (!msg) return [];
    const m = obj(b.message);
    return [
      {
        instance: str(b.instanceName) ?? str(b.owner) ?? "",
        message: msg,
        isGroup: m.isGroup === true || isGroupJid(msg.chatJid),
        pushName: str(m.senderName),
      },
    ];
  }
}
