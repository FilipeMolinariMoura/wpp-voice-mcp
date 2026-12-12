import type { MessageKind, WaMessage } from "./types.js";

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj => (x && typeof x === "object" ? (x as Obj) : {});
const str = (x: unknown): string | undefined => (typeof x === "string" && x ? x : undefined);
const num = (x: unknown): number | undefined => {
  if (typeof x === "number" && Number.isFinite(x)) return x;
  if (typeof x === "string" && /^\d+$/.test(x)) return Number(x);
  const low = obj(x).low;
  return typeof low === "number" ? low : undefined;
};

/** Lê o conteúdo de uma mensagem no formato Baileys (o que a Evolution devolve). */
export function parseBaileysContent(
  message: unknown,
  messageType?: string,
): Pick<WaMessage, "kind" | "text" | "mimetype" | "fileName" | "seconds"> {
  let m = obj(message);
  const inner = obj(m.ephemeralMessage).message ?? obj(m.viewOnceMessage).message ?? obj(m.viewOnceMessageV2).message;
  if (inner) m = obj(inner);
  const docCap = obj(obj(m.documentWithCaptionMessage).message).documentMessage;
  if (docCap) m = { documentMessage: docCap };

  if (str(m.conversation)) return { kind: "texto", text: str(m.conversation) };
  if (m.extendedTextMessage) return { kind: "texto", text: str(obj(m.extendedTextMessage).text) };
  if (m.audioMessage) {
    const a = obj(m.audioMessage);
    return { kind: "audio", mimetype: str(a.mimetype) ?? "audio/ogg", seconds: num(a.seconds) };
  }
  if (m.imageMessage) {
    const a = obj(m.imageMessage);
    return { kind: "imagem", text: str(a.caption), mimetype: str(a.mimetype) ?? "image/jpeg" };
  }
  if (m.videoMessage) {
    const a = obj(m.videoMessage);
    return { kind: "video", text: str(a.caption), mimetype: str(a.mimetype) ?? "video/mp4", seconds: num(a.seconds) };
  }
  if (m.documentMessage) {
    const a = obj(m.documentMessage);
    return {
      kind: "documento",
      text: str(a.caption),
      mimetype: str(a.mimetype),
      fileName: str(a.fileName) ?? str(a.title),
    };
  }
  if (m.stickerMessage) return { kind: "figurinha" };
  if (m.locationMessage) {
    const a = obj(m.locationMessage);
    return {
      kind: "localizacao",
      text: [str(a.name), str(a.address), `${num(a.degreesLatitude) ?? ""},${num(a.degreesLongitude) ?? ""}`]
        .filter(Boolean)
        .join(" · "),
    };
  }
  if (m.contactMessage) return { kind: "contato", text: str(obj(m.contactMessage).displayName) };
  if (m.reactionMessage) return { kind: "reacao", text: str(obj(m.reactionMessage).text) };
  const map: Record<string, MessageKind> = {
    conversation: "texto",
    audioMessage: "audio",
    imageMessage: "imagem",
    videoMessage: "video",
    documentMessage: "documento",
  };
  return { kind: (messageType && map[messageType]) || "outro" };
}

export function parseEvolutionRecord(rec: unknown): WaMessage | null {
  const r = obj(rec);
  const key = obj(r.key);
  const id = str(key.id);
  const chatJid = str(key.remoteJid);
  if (!id || !chatJid) return null;
  const ts = num(r.messageTimestamp) ?? 0;
  return {
    id,
    chatJid,
    fromMe: key.fromMe === true,
    timestamp: ts > 1e12 ? Math.floor(ts / 1000) : ts,
    senderName: str(r.pushName),
    senderJid: str(key.participant) ?? str(r.participant),
    ...parseBaileysContent(r.message, str(r.messageType)),
  };
}

/** Formato uazapi (campos achatados). Alguns nomes não estão confirmados na documentação pública. */
export function parseUazapiMessage(rec: unknown): WaMessage | null {
  const r = obj(rec);
  const id = str(r.messageid) ?? str(r.id);
  const chatJid = str(r.chatid);
  if (!id || !chatJid) return null;
  const ts = num(r.messageTimestamp) ?? 0;
  const type = (str(r.messageType) ?? str(r.type) ?? "").toLowerCase();
  const content = obj(r.content);
  let kind: MessageKind = "outro";
  if (type.includes("conversation") || type.includes("extendedtext") || type === "text") kind = "texto";
  else if (type.includes("audio") || type === "ptt") kind = "audio";
  else if (type.includes("image")) kind = "imagem";
  else if (type.includes("video")) kind = "video";
  else if (type.includes("document")) kind = "documento";
  else if (type.includes("sticker")) kind = "figurinha";
  else if (type.includes("location")) kind = "localizacao";
  else if (type.includes("reaction")) kind = "reacao";
  else if (str(r.text)) kind = "texto";
  return {
    id,
    chatJid,
    fromMe: r.fromMe === true,
    timestamp: ts > 1e12 ? Math.floor(ts / 1000) : ts,
    senderName: str(r.senderName),
    senderJid: str(r.sender),
    kind,
    text: str(r.text) ?? str(content.caption) ?? str(content.text),
    mimetype: str(content.mimetype) ?? str(r.mimetype),
    fileName: str(content.fileName) ?? str(r.fileName),
    seconds: num(content.seconds),
  };
}

export { obj, str, num };
