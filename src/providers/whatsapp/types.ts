/** Interface normalizada: o resto do código não sabe se é Evolution ou uazapi. */
export interface InstanceRef {
  name: string;
  /** Token da instância (uazapi). Na Evolution, a chave global basta. */
  token?: string;
}

export type MessageKind =
  "texto" | "audio" | "imagem" | "video" | "documento" | "figurinha" | "localizacao" | "contato" | "reacao" | "outro";

export interface Chat {
  jid: string;
  name?: string;
  isGroup: boolean;
  lastMessageAt?: number;
  unread?: number;
  preview?: string;
}

export interface Contact {
  jid: string;
  name?: string;
}

export interface WaMessage {
  id: string;
  chatJid: string;
  fromMe: boolean;
  /** Segundos desde 1970. */
  timestamp: number;
  senderName?: string;
  senderJid?: string;
  kind: MessageKind;
  text?: string;
  mimetype?: string;
  fileName?: string;
  seconds?: number;
}

export interface MediaPayload {
  base64: string;
  mimetype: string;
  fileName?: string;
}

export interface ConnectResult {
  pairingCode?: string;
  qrCode?: string;
  qrImageBase64?: string;
}

export type ConnectionState = "conectado" | "conectando" | "desconectado" | "desconhecido";

export interface SendResult {
  id?: string;
}

export interface MediaToSend {
  to: string;
  kind: "image" | "video" | "document" | "audio";
  /** URL pública ou base64 puro. */
  media: string;
  mimetype?: string;
  fileName?: string;
  caption?: string;
  delayMs?: number;
}

export interface IncomingMessage {
  instance: string;
  message: WaMessage;
  isGroup: boolean;
  pushName?: string;
}

export interface WhatsAppProvider {
  readonly name: "evolution" | "uazapi" | "fake";
  sendText(
    inst: InstanceRef,
    to: string,
    text: string,
    opts?: { delayMs?: number; quotedId?: string },
  ): Promise<SendResult>;
  sendAudio(inst: InstanceRef, to: string, audio: string, opts?: { delayMs?: number }): Promise<SendResult>;
  sendMedia(inst: InstanceRef, media: MediaToSend): Promise<SendResult>;
  sendPresence(inst: InstanceRef, to: string, presence: "composing" | "recording", ms: number): Promise<void>;
  listChats(inst: InstanceRef, limit: number): Promise<Chat[]>;
  findContacts(inst: InstanceRef): Promise<Contact[]>;
  /** Mensagens da conversa, da mais antiga para a mais nova. */
  getMessages(inst: InstanceRef, chatJid: string, limit: number): Promise<WaMessage[]>;
  downloadMedia(inst: InstanceRef, messageId: string, chatJid: string): Promise<MediaPayload>;
  connectionState(inst: InstanceRef): Promise<ConnectionState>;
  connect(inst: InstanceRef, phone?: string): Promise<ConnectResult>;
  createInstance(name: string, phone?: string): Promise<{ name: string; token?: string }>;
  setWebhook(inst: InstanceRef, url: string): Promise<void>;
  /** Desconecta o aparelho (o cliente lê um QR Code novo depois). Opcional. */
  disconnect?(inst: InstanceRef): Promise<void>;
  /** Traduz o corpo de um webhook de mensagem recebida. Lista vazia se não for mensagem. */
  parseWebhook(body: unknown): IncomingMessage[];
}
