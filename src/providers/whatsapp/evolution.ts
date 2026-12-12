import { requestJson } from "../../http-client.js";
import { isGroupJid } from "../../domain/phone.js";
import { obj, parseEvolutionRecord, str, num } from "./parse.js";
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
 * Evolution API v2 (open source, roda no mesmo docker compose).
 * Endpoints conferidos na documentação v2: message/sendText, sendWhatsAppAudio,
 * sendMedia, chat/findChats, findContacts, findMessages, getBase64FromMediaMessage,
 * sendPresence, instance/create, connect, connectionState e webhook/set.
 */
export class EvolutionProvider implements WhatsAppProvider {
  readonly name = "evolution" as const;
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
  ) {}

  private call<T>(method: "GET" | "POST", path: string, json?: unknown, timeoutMs?: number): Promise<T> {
    return requestJson<T>("Evolution API", `${this.baseUrl.replace(/\/+$/, "")}/${path}`, {
      method,
      headers: { apikey: this.apiKey },
      json,
      timeoutMs,
      retries: method === "GET" ? 2 : 0,
    });
  }

  private enc(inst: InstanceRef) {
    return encodeURIComponent(inst.name);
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
    const body: Record<string, unknown> = { number: this.num(to), text, linkPreview: true };
    if (opts.delayMs) body.delay = opts.delayMs;
    if (opts.quotedId) body.quoted = { key: { id: opts.quotedId } };
    const r = await this.call<Record<string, unknown>>("POST", `message/sendText/${this.enc(inst)}`, body, 60_000);
    return { id: str(obj(r.key).id) };
  }

  async sendAudio(inst: InstanceRef, to: string, audio: string, opts: { delayMs?: number } = {}): Promise<SendResult> {
    const body: Record<string, unknown> = { number: this.num(to), audio, encoding: true };
    if (opts.delayMs) body.delay = opts.delayMs;
    const r = await this.call<Record<string, unknown>>(
      "POST",
      `message/sendWhatsAppAudio/${this.enc(inst)}`,
      body,
      90_000,
    );
    return { id: str(obj(r.key).id) };
  }

  async sendMedia(inst: InstanceRef, m: MediaToSend): Promise<SendResult> {
    const body: Record<string, unknown> = {
      number: this.num(m.to),
      mediatype: m.kind,
      media: m.media,
    };
    if (m.mimetype) body.mimetype = m.mimetype;
    if (m.caption) body.caption = m.caption;
    if (m.fileName) body.fileName = m.fileName;
    if (m.delayMs) body.delay = m.delayMs;
    const r = await this.call<Record<string, unknown>>("POST", `message/sendMedia/${this.enc(inst)}`, body, 120_000);
    return { id: str(obj(r.key).id) };
  }

  async sendPresence(inst: InstanceRef, to: string, presence: "composing" | "recording", ms: number): Promise<void> {
    await this.call(
      "POST",
      `chat/sendPresence/${this.enc(inst)}`,
      { number: this.num(to), presence, delay: ms },
      ms + 15_000,
    );
  }

  async listChats(inst: InstanceRef, limit: number): Promise<Chat[]> {
    const r = await this.call<unknown>("POST", `chat/findChats/${this.enc(inst)}`, {});
    const arr = Array.isArray(r) ? r : [];
    const chats: Chat[] = [];
    for (const raw of arr) {
      const c = obj(raw);
      const jid = str(c.remoteJid) ?? str(c.id);
      if (!jid || jid === "status@broadcast" || jid.endsWith("@newsletter")) continue;
      const last = obj(c.lastMessage);
      const lastTs = num(last.messageTimestamp);
      const updated = str(c.updatedAt) ? Date.parse(str(c.updatedAt)!) / 1000 : undefined;
      const lastMsg = parseEvolutionRecord(last);
      chats.push({
        jid,
        name: str(c.name) ?? str(c.pushName) ?? (isGroupJid(jid) ? str(c.subject) : undefined),
        isGroup: isGroupJid(jid),
        lastMessageAt: lastTs ?? (Number.isFinite(updated) ? updated : undefined),
        unread: num(c.unreadCount) ?? num(c.unreadMessages),
        preview: lastMsg?.text,
      });
    }
    return chats.sort((a, b) => (b.lastMessageAt ?? 0) - (a.lastMessageAt ?? 0)).slice(0, limit);
  }

  async findContacts(inst: InstanceRef): Promise<Contact[]> {
    const r = await this.call<unknown>("POST", `chat/findContacts/${this.enc(inst)}`, { where: {} });
    const arr = Array.isArray(r) ? r : [];
    return arr
      .map((raw): Contact | null => {
        const c = obj(raw);
        const jid = str(c.remoteJid) ?? str(c.id);
        return jid ? { jid, name: str(c.pushName) ?? str(c.name) } : null;
      })
      .filter((c): c is Contact => c !== null && !c.jid.endsWith("@lid"));
  }

  async getMessages(inst: InstanceRef, chatJid: string, limit: number): Promise<WaMessage[]> {
    const r = await this.call<Record<string, unknown>>("POST", `chat/findMessages/${this.enc(inst)}`, {
      where: { key: { remoteJid: chatJid } },
      page: 1,
      offset: limit,
    });
    const records = obj(r.messages).records;
    const arr = Array.isArray(records) ? records : Array.isArray(r) ? (r as unknown[]) : [];
    return arr
      .map(parseEvolutionRecord)
      .filter((m): m is WaMessage => m !== null)
      .sort((a, b) => a.timestamp - b.timestamp)
      .slice(-limit);
  }

  async downloadMedia(inst: InstanceRef, messageId: string): Promise<MediaPayload> {
    const r = await this.call<Record<string, unknown>>(
      "POST",
      `chat/getBase64FromMediaMessage/${this.enc(inst)}`,
      { message: { key: { id: messageId } }, convertToMp4: false },
      90_000,
    );
    const base64 = str(r.base64);
    if (!base64) throw new Error("A Evolution não devolveu o conteúdo da mídia.");
    return { base64, mimetype: str(r.mimetype) ?? "application/octet-stream", fileName: str(r.fileName) };
  }

  async connectionState(inst: InstanceRef): Promise<ConnectionState> {
    try {
      const r = await this.call<Record<string, unknown>>("GET", `instance/connectionState/${this.enc(inst)}`);
      const state = str(obj(r.instance).state) ?? str(r.state);
      if (state === "open") return "conectado";
      if (state === "connecting") return "conectando";
      if (state === "close") return "desconectado";
      return "desconhecido";
    } catch {
      return "desconhecido";
    }
  }

  async connect(inst: InstanceRef, phone?: string): Promise<ConnectResult> {
    const q = phone ? `?number=${encodeURIComponent(phone)}` : "";
    const r = await this.call<Record<string, unknown>>("GET", `instance/connect/${this.enc(inst)}${q}`);
    const b64 = str(r.base64);
    return {
      pairingCode: str(r.pairingCode),
      qrCode: str(r.code),
      qrImageBase64: b64 ? b64.replace(/^data:image\/\w+;base64,/, "") : undefined,
    };
  }

  async createInstance(name: string, phone?: string): Promise<{ name: string; token?: string }> {
    const body: Record<string, unknown> = { instanceName: name, integration: "WHATSAPP-BAILEYS", qrcode: !phone };
    if (phone) body.number = phone;
    const r = await this.call<Record<string, unknown>>("POST", "instance/create", body);
    const hash = r.hash;
    return { name, token: typeof hash === "string" ? hash : str(obj(hash).apikey) };
  }

  async setWebhook(inst: InstanceRef, url: string): Promise<void> {
    // Formato aninhado ("webhook": {...}), usado pela Evolution v2.2+. A referência
    // antiga da v2 mostra campos achatados; se a sua versão recusar, atualize a Evolution.
    await this.call("POST", `webhook/set/${this.enc(inst)}`, {
      webhook: { enabled: true, url, byEvents: false, base64: false, events: ["MESSAGES_UPSERT"] },
    });
  }

  parseWebhook(body: unknown): IncomingMessage[] {
    const b = obj(body);
    const event = (str(b.event) ?? "").toLowerCase().replace(/_/g, ".");
    if (event !== "messages.upsert") return [];
    const instance = str(b.instance) ?? "";
    const items = Array.isArray(b.data) ? b.data : [b.data];
    const out: IncomingMessage[] = [];
    for (const it of items) {
      const msg = parseEvolutionRecord(it);
      if (!msg) continue;
      out.push({ instance, message: msg, isGroup: isGroupJid(msg.chatJid), pushName: str(obj(it).pushName) });
    }
    return out;
  }
}
