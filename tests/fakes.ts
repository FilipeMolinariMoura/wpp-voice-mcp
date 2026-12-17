import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { loadConfig, type Config } from "../src/config.js";
import { createContext, type AppContext, type Providers } from "../src/context.js";
import { buildServer } from "../src/server.js";
import type { Edition } from "../src/tools/index.js";
import { KeyedQueue } from "../src/util/async.js";
import type {
  Chat,
  ConnectionState,
  ConnectResult,
  Contact,
  IncomingMessage,
  InstanceRef,
  MediaPayload,
  MediaToSend,
  WaMessage,
  WhatsAppProvider,
} from "../src/providers/whatsapp/types.js";
import type {
  AudioFile,
  CloneResult,
  SttProvider,
  TtsProvider,
  Voice,
  VoiceTuning,
} from "../src/providers/voice/types.js";
import type {
  ChatMessage,
  GeneratedImage,
  ImageProvider,
  LlmProvider,
  VideoJob,
  VideoProvider,
} from "../src/providers/ai/types.js";
import { EvolutionProvider } from "../src/providers/whatsapp/evolution.js";
import { setLogLevel } from "../src/logger.js";

setLogLevel("error");

export const OWNER = "5511999990000";

export interface Sent {
  kind: "text" | "audio" | "media";
  inst: string;
  to: string;
  text?: string;
  audio?: string;
  media?: MediaToSend;
  delayMs?: number;
}

export class FakeWhatsApp implements WhatsAppProvider {
  readonly name = "fake" as const;
  contacts: Contact[] = [];
  chats: Chat[] = [];
  messages = new Map<string, WaMessage[]>();
  media = new Map<string, MediaPayload>();
  sent: Sent[] = [];
  state: ConnectionState = "conectado";
  created: string[] = [];
  webhooks: { inst: string; url: string }[] = [];
  failSend = false;
  private evo = new EvolutionProvider("http://x", "chave-falsa-123");

  async sendText(inst: InstanceRef, to: string, text: string, opts: { delayMs?: number } = {}) {
    if (this.failSend) throw new Error("falha simulada");
    this.sent.push({ kind: "text", inst: inst.name, to, text, delayMs: opts.delayMs });
    return { id: `m${this.sent.length}` };
  }
  async sendAudio(inst: InstanceRef, to: string, audio: string, opts: { delayMs?: number } = {}) {
    this.sent.push({ kind: "audio", inst: inst.name, to, audio, delayMs: opts.delayMs });
    return { id: `m${this.sent.length}` };
  }
  async sendMedia(inst: InstanceRef, m: MediaToSend) {
    this.sent.push({ kind: "media", inst: inst.name, to: m.to, media: m });
    return { id: `m${this.sent.length}` };
  }
  async sendPresence() {}
  async listChats(_inst: InstanceRef, limit: number) {
    return this.chats.slice(0, limit);
  }
  async findContacts() {
    return this.contacts;
  }
  async getMessages(_inst: InstanceRef, jid: string, limit: number) {
    return (this.messages.get(jid) ?? []).slice(-limit);
  }
  async downloadMedia(_inst: InstanceRef, id: string) {
    const m = this.media.get(id);
    if (!m) throw new Error("mídia não encontrada");
    return m;
  }
  async connectionState() {
    return this.state;
  }
  async connect(_inst: InstanceRef, phone?: string): Promise<ConnectResult> {
    return phone ? { pairingCode: "ABCD-1234" } : { qrImageBase64: Buffer.from("qr").toString("base64") };
  }
  async createInstance(name: string) {
    this.created.push(name);
    return { name, token: "tok-" + name };
  }
  async setWebhook(inst: InstanceRef, url: string) {
    this.webhooks.push({ inst: inst.name, url });
  }
  parseWebhook(body: unknown): IncomingMessage[] {
    return this.evo.parseWebhook(body);
  }
}

export class FakeTts implements TtsProvider {
  readonly name = "fake";
  readonly enabled = true;
  readonly defaultVoice = "v-padrao";
  supportsClone = true;
  clones: { name: string; files: AudioFile[] }[] = [];
  spoken: { text: string; voice?: string; tuning?: VoiceTuning }[] = [];
  deleted: string[] = [];
  left?: number;
  failClone = false;
  extraVoices: Voice[] = [];
  async synthesize(text: string, voiceId?: string, tuning?: VoiceTuning) {
    this.spoken.push({ text, voice: voiceId, ...(tuning ? { tuning } : {}) });
    return { audio: Buffer.from(`audio:${text}`), mimetype: "audio/mpeg" };
  }
  async listVoices(): Promise<Voice[]> {
    return [{ id: "v-padrao", name: "Padrão" }, { id: "v2", name: "Outra" }, ...this.extraVoices];
  }
  async cloneVoice(name: string, files: AudioFile[]): Promise<CloneResult> {
    if (this.failClone) throw new Error("fora do ar");
    this.clones.push({ name, files });
    return { voiceId: `clone-${this.clones.length}`, requiresVerification: false };
  }
  async deleteVoice(id: string) {
    this.deleted.push(id);
  }
  async remainingChars() {
    return this.left;
  }
}

export class FakeStt implements SttProvider {
  readonly name = "fake";
  enabled = true;
  calls = 0;
  async transcribe(f: AudioFile) {
    this.calls++;
    return `transcrição de ${f.data.toString()}`;
  }
}

export class FakeLlm implements LlmProvider {
  enabled = true;
  reply = JSON.stringify({ resposta: "Oi! Funcionamos das 9h às 18h.", precisaHumano: false });
  calls: ChatMessage[][] = [];
  async chat(messages: ChatMessage[]) {
    this.calls.push(messages);
    return this.reply;
  }
}

export class FakeImages implements ImageProvider {
  enabled = true;
  defaultModel = "img/modelo";
  async generate(): Promise<GeneratedImage> {
    return { data: Buffer.from("png-bytes"), mimetype: "image/png" };
  }
}

export class FakeVideo implements VideoProvider {
  enabled = true;
  defaultModel = "vid/modelo";
  polls = 0;
  finishAfter = 2;
  async submit(): Promise<VideoJob> {
    return { id: "job-1", status: "pending" };
  }
  async poll(id: string): Promise<VideoJob> {
    this.polls++;
    return { id, status: this.polls >= this.finishAfter ? "completed" : "in_progress", progress: 50 };
  }
  async download() {
    return { data: Buffer.from("mp4-bytes"), mimetype: "video/mp4" };
  }
}

export interface Harness {
  ctx: AppContext;
  config: Config;
  wa: FakeWhatsApp;
  tts: FakeTts;
  stt: FakeStt;
  llm: FakeLlm;
  images: FakeImages;
  video: FakeVideo;
  now: { t: number };
  dir: string;
}

export function tmpDir(): string {
  return mkdtempSync(join(tmpdir(), "wvm-test-"));
}

export function baseEnv(dir: string, extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    EVOLUTION_URL: "http://evolution.test",
    EVOLUTION_API_KEY: "chave-teste-123",
    OWNER_PHONE: OWNER,
    OWNER_NAME: "Filipe",
    DATA_DIR: dir,
    SEND_MIN_INTERVAL_SECONDS: "0",
    SEND_JITTER_SECONDS: "0",
    ...extra,
  };
}

export function harness(extraEnv: Record<string, string> = {}, start = Date.parse("2026-12-14T13:00:00Z")): Harness {
  const dir = tmpDir();
  const config = loadConfig(baseEnv(dir, extraEnv));
  const wa = new FakeWhatsApp();
  const tts = new FakeTts();
  const stt = new FakeStt();
  const llm = new FakeLlm();
  const images = new FakeImages();
  const video = new FakeVideo();
  const now = { t: start };
  const providers: Providers = { wa, tts, stt, llm, images, video };
  const ctx = createContext(config, providers, {
    tenantId: "local",
    dataDir: join(dir, "local"),
    numbers: [{ apelido: "pessoal", instancia: "pessoal", telefone: OWNER }],
    allowAddNumbers: true,
    ownerPhone: OWNER,
    clock: () => new Date(now.t),
    sleep: async () => {},
    rng: () => 0.5,
    queue: new KeyedQueue(),
  });
  return { ctx, config, wa, tts, stt, llm, images, video, now, dir };
}

export function msg(p: Partial<WaMessage> & { id: string; chatJid: string }): WaMessage {
  return { fromMe: false, timestamp: 1_765_700_000, kind: "texto", ...p };
}

export async function connectClient(ctx: AppContext, edition: Edition = "completa"): Promise<Client> {
  const server = buildServer(ctx, { sleep: async () => {} }, edition);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "teste", version: "1.0.0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

export function textOf(r: unknown): string {
  const content = (r as { content: { type: string; text?: string }[] }).content;
  return content
    .filter((c) => c.type === "text")
    .map((c) => c.text)
    .join("\n");
}
