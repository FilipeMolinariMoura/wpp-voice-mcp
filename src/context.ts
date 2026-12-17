import { monthKey } from "./util/time.js";
import { join } from "node:path";
import type { Config } from "./config.js";
import { JsonStore } from "./util/store.js";
import type { WhatsAppProvider } from "./providers/whatsapp/types.js";
import type { SttProvider, TtsProvider } from "./providers/voice/types.js";
import type { ImageProvider, LlmProvider, VideoProvider } from "./providers/ai/types.js";
import { NumberRegistry, type NumberEntry } from "./services/numbers.js";
import { Outbox, type OutboxData } from "./services/outbox.js";
import { RateLimiter } from "./services/rate-limiter.js";
import { UsageMeter, type Metric, type UsageData } from "./services/usage.js";
import { AuditLog } from "./services/audit.js";
import { Sender } from "./services/sender.js";
import { MediaService } from "./services/media.js";
import { NotesService, type NotesData } from "./services/notes.js";
import { AgendaService, type AgendaData } from "./services/agenda.js";
import { KnowledgeService, type KnowledgeData } from "./services/knowledge.js";
import { VoiceSettingsService, type VoiceSettings } from "./services/voice-settings.js";
import { AttendantService, type AttendantConfig, defaultAttendantConfig } from "./services/attendant.js";
import type { StyleProfile } from "./domain/style.js";
import type { KeyedQueue } from "./util/async.js";
import { log } from "./logger.js";
import { ref } from "./services/numbers.js";

export interface Providers {
  wa: WhatsAppProvider;
  tts: TtsProvider;
  stt: SttProvider;
  llm: LlmProvider;
  images: ImageProvider;
  video: VideoProvider;
}

export interface ContextOptions {
  tenantId: string;
  tenantName?: string;
  dataDir: string;
  numbers: NumberEntry[];
  /** Números extras guardados em disco (modo local, conectar_whatsapp). */
  allowAddNumbers: boolean;
  ownerPhone?: string;
  limits?: Partial<Record<Metric, number>>;
  voiceFallback?: string;
  clock?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  rng?: () => number;
  queue?: KeyedQueue;
}

export interface AppContext {
  config: Config;
  tenantId: string;
  tenantName?: string;
  dataDir: string;
  clock: () => Date;
  providers: Providers;
  numbers: NumberRegistry;
  outbox: Outbox;
  limiter: RateLimiter;
  usage: UsageMeter;
  audit: AuditLog;
  sender: Sender;
  media: MediaService;
  notes: NotesService;
  agenda: AgendaService;
  knowledge: KnowledgeService;
  voice: VoiceSettingsService;
  style: JsonStore<{ perfil?: StyleProfile }>;
  attendant: AttendantService;
  /** Manda um aviso no WhatsApp do próprio dono (lembretes, atendente). */
  notifyOwner(text: string): Promise<boolean>;
}

export function createContext(config: Config, providers: Providers, o: ContextOptions): AppContext {
  const clock = o.clock ?? (() => new Date());
  const file = (name: string) => join(o.dataDir, name);
  const numbers = new NumberRegistry(
    o.allowAddNumbers ? new JsonStore<{ numeros: NumberEntry[] }>(file("numeros.json"), () => ({ numeros: [] })) : null,
    o.numbers,
    o.ownerPhone,
  );
  const outbox = new Outbox(
    new JsonStore<OutboxData>(file("rascunhos.json"), () => ({ rascunhos: [] })),
    config.DRAFT_TTL_MINUTES,
    clock,
  );
  const limiter = new RateLimiter(
    new JsonStore<{ envios: Record<string, number[]> }>(file("envios.json"), () => ({ envios: {} })),
    {
      perHour: config.SEND_LIMIT_PER_HOUR,
      perDay: config.SEND_LIMIT_PER_DAY,
      minIntervalMs: config.SEND_MIN_INTERVAL_SECONDS * 1000,
      jitterMs: config.SEND_JITTER_SECONDS * 1000,
    },
    clock,
    o.rng,
  );
  const usage = new UsageMeter(
    new JsonStore<UsageData>(file("consumo.json"), () => ({ mes: "", uso: {} })),
    {
      tts_caracteres: o.limits?.tts_caracteres ?? config.LIMIT_TTS_CHARS_MONTH,
      atendente_respostas: o.limits?.atendente_respostas ?? config.LIMIT_ATTENDANT_REPLIES_MONTH,
      imagens: o.limits?.imagens ?? config.LIMIT_IMAGES_MONTH,
      videos: o.limits?.videos ?? config.LIMIT_VIDEOS_MONTH,
      envios: o.limits?.envios ?? config.LIMIT_SENDS_MONTH,
    },
    config.ENFORCE_USAGE_LIMITS,
    config.TZ,
    clock,
  );
  const audit = new AuditLog(o.dataDir, clock);
  const voice = new VoiceSettingsService(
    new JsonStore<VoiceSettings>(file("voz.json"), () => ({})),
    o.voiceFallback ?? providers.tts.defaultVoice,
    () => monthKey(clock(), config.TZ),
  );
  const sender = new Sender({
    wa: providers.wa,
    tts: providers.tts,
    numbers,
    outbox,
    limiter,
    usage,
    audit,
    dataDir: o.dataDir,
    typing: config.TYPING_SIMULATION,
    dryRun: config.DRY_RUN,
    voice: () => voice.current(),
    voiceTuning: (id) => voice.tuningFor(id),
    queue: o.queue,
    clock,
    sleep: o.sleep,
    rng: o.rng,
  });
  const media = new MediaService(
    new JsonStore(file("midias.json"), () => ({ midias: {} })),
    providers.wa,
    providers.stt,
    o.dataDir,
  );
  const notes = new NotesService(new JsonStore<NotesData>(file("anotacoes.json"), () => ({ contatos: {} })), clock);
  const agenda = new AgendaService(new JsonStore<AgendaData>(file("agenda.json"), () => ({ compromissos: [] })), clock);
  const knowledge = new KnowledgeService(
    new JsonStore<KnowledgeData>(file("conhecimento.json"), () => ({ perfil: {}, documentos: [] })),
    config.KB_MAX_DOCS,
    clock,
  );
  const style = new JsonStore<{ perfil?: StyleProfile }>(file("estilo.json"), () => ({}));
  const attendant = new AttendantService(
    new JsonStore<AttendantConfig>(file("atendente.json"), defaultAttendantConfig),
    clock,
  );

  const ctx: AppContext = {
    config,
    tenantId: o.tenantId,
    tenantName: o.tenantName,
    dataDir: o.dataDir,
    clock,
    providers,
    numbers,
    outbox,
    limiter,
    usage,
    audit,
    sender,
    media,
    notes,
    agenda,
    knowledge,
    voice,
    style,
    attendant,
    async notifyOwner(text: string): Promise<boolean> {
      try {
        const entry = await numbers.get();
        const owner = numbers.owner(entry);
        if (!owner) {
          log.warn("aviso ao dono sem OWNER_PHONE", { tenant: o.tenantId });
          return false;
        }
        if (config.DRY_RUN) {
          log.info("aviso ao dono (simulado)", { tenant: o.tenantId });
          return true;
        }
        await providers.wa.sendText(ref(entry), owner, text);
        await audit.write({ acao: "aviso_ao_dono", destino: owner, texto: text });
        return true;
      } catch (err) {
        log.warn("não consegui avisar o dono", { tenant: o.tenantId, erro: (err as Error).message });
        return false;
      }
    },
  };
  return ctx;
}
