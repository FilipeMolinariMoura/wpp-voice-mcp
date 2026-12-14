import { z } from "zod";

// Mensagens de validação em português do Brasil (config e entradas das ferramentas).
z.config(z.locales.ptBR());

/**
 * Toda a configuração vem de variáveis de ambiente (veja .env.example).
 * Nenhum segredo fica no código. Valores inválidos derrubam o processo na
 * partida, com uma mensagem que diz qual variável corrigir.
 */
const bool = z
  .enum(["true", "false", "1", "0", "sim", "nao", "não"])
  .transform((v) => ["true", "1", "sim"].includes(v));

const int = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

const EnvSchema = z.object({
  /** local: um dono, seu próprio servidor. hosted: vários clientes (plano "Tudo pronto"). */
  MODE: z.enum(["local", "hosted"]).default("local"),

  // Provedor de WhatsApp
  WHATSAPP_PROVIDER: z.enum(["evolution", "uazapi"]).default("evolution"),
  EVOLUTION_URL: z.string().url().optional(),
  EVOLUTION_API_KEY: z.string().min(8).optional(),
  UAZAPI_URL: z.string().url().optional(),
  UAZAPI_ADMIN_TOKEN: z.string().min(8).optional(),
  /** Números já existentes: JSON [{"apelido":"pessoal","telefone":"5511...","instancia":"pessoal","token":"..."}] */
  WHATSAPP_NUMBERS: z.string().optional(),
  OWNER_NAME: z.string().default("o dono deste número"),
  /** Seu próprio WhatsApp: destino de "eu", lembretes, avisos do atendente e do provisionamento. */
  OWNER_PHONE: z.string().optional(),
  /** Instância usada para mandar avisos administrativos e boas-vindas (modo hosted). */
  ADMIN_INSTANCE: z.string().optional(),

  // Voz (texto para fala)
  TTS_PROVIDER: z.enum(["elevenlabs", "fish", "openai", "none"]).default("none"),
  ELEVENLABS_API_KEY: z.string().optional(),
  ELEVENLABS_VOICE_ID: z.string().optional(),
  ELEVENLABS_MODEL: z.string().default("eleven_multilingual_v2"),
  ELEVENLABS_OUTPUT_FORMAT: z.string().default("mp3_44100_128"),
  ELEVENLABS_STT_MODEL: z.string().default("scribe_v1"),
  FISH_API_KEY: z.string().optional(),
  FISH_VOICE_ID: z.string().optional(),
  FISH_MODEL: z.string().default("s2.1-pro-free"),
  OPENAI_TTS_URL: z.string().url().default("http://kokoro:8880/v1"),
  OPENAI_TTS_API_KEY: z.string().default("nao-precisa"),
  OPENAI_TTS_MODEL: z.string().default("kokoro"),
  OPENAI_TTS_VOICE: z.string().default("pf_dora"),

  // Transcrição (fala para texto)
  STT_PROVIDER: z.enum(["elevenlabs", "openai", "none"]).default("none"),
  OPENAI_STT_URL: z.string().url().default("http://whisper:8000/v1"),
  OPENAI_STT_API_KEY: z.string().default("nao-precisa"),
  OPENAI_STT_MODEL: z.string().default("Systran/faster-whisper-small"),
  STT_LANGUAGE: z.string().default("pt"),

  // OpenRouter: atendente de IA, imagens e vídeos
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_BASE_URL: z.string().url().default("https://openrouter.ai/api/v1"),
  OPENROUTER_APP_URL: z.string().url().optional(),
  OPENROUTER_APP_NAME: z.string().default("whatsapp-voice-mcp"),
  ATTENDANT_MODEL: z.string().default("google/gemini-3.6-flash"),
  IMAGE_MODEL: z.string().default("bytedance-seed/seedream-4.5"),
  VIDEO_MODEL: z.string().default("bytedance/seedance-2.0"),
  VIDEO_WAIT_SECONDS: int(10, 900).default(240),

  // Segurança e ritmo de envio
  CONFIRMATION_MODE: z.enum(["draft", "direct"]).default("draft"),
  SEND_LIMIT_PER_HOUR: int(1, 1000).default(30),
  SEND_LIMIT_PER_DAY: int(1, 10000).default(200),
  SEND_MIN_INTERVAL_SECONDS: z.coerce.number().min(0).max(3600).default(4),
  SEND_JITTER_SECONDS: z.coerce.number().min(0).max(3600).default(3),
  TYPING_SIMULATION: bool.default(true),
  DRAFT_TTL_MINUTES: int(1, 10080).default(60),
  BULK_MAX_RECIPIENTS: int(1, 5000).default(200),
  ALLOWED_RECIPIENTS: z.string().optional(),
  BLOCKED_RECIPIENTS: z.string().optional(),
  DRY_RUN: bool.default(false),

  // Limites de consumo por mês (plano). Valem no modo hosted ou com ENFORCE_USAGE_LIMITS=true.
  ENFORCE_USAGE_LIMITS: bool.optional(),
  LIMIT_TTS_CHARS_MONTH: int(0, 10_000_000).default(20000),
  LIMIT_ATTENDANT_REPLIES_MONTH: int(0, 1_000_000).default(500),
  LIMIT_IMAGES_MONTH: int(0, 100_000).default(30),
  LIMIT_VIDEOS_MONTH: int(0, 10_000).default(2),
  LIMIT_SENDS_MONTH: int(0, 1_000_000).default(0),

  // Agenda e base de conhecimento
  REMINDER_MINUTES_BEFORE: z.string().default("60"),
  KB_MAX_URL_BYTES: int(10_000, 20_000_000).default(3_000_000),
  KB_MAX_DOCS: int(1, 10_000).default(300),

  // Transporte
  MCP_TRANSPORT: z.enum(["stdio", "http"]).default("stdio"),
  PORT: int(1, 65535).default(8787),
  HOST: z.string().default("0.0.0.0"),
  MCP_AUTH_TOKEN: z.string().min(24, "MCP_AUTH_TOKEN precisa de 24+ caracteres (use: openssl rand -hex 32)").optional(),
  PUBLIC_URL: z.string().url().optional(),
  MAX_BODY_BYTES: int(10_000, 50_000_000).default(8_000_000),
  CORS_ORIGINS: z.string().optional(),
  METRICS_TOKEN: z.string().min(16, "METRICS_TOKEN precisa de 16+ caracteres").optional(),
  /** Segredo do caminho do webhook de mensagens recebidas (modo local). */
  WEBHOOK_SECRET: z.string().min(16, "WEBHOOK_SECRET precisa de 16+ caracteres (use: openssl rand -hex 24)").optional(),

  // Provisionamento (modo hosted)
  PROVISIONING_SECRET: z
    .string()
    .min(16, "PROVISIONING_SECRET precisa de 16+ caracteres e deve ser igual ao da landing")
    .optional(),
  AUTO_PROVISION: bool.default(false),
  NOTIFY_WEBHOOK_URL: z.string().url().optional(),

  // Painel do cliente e e-mail (modo hosted)
  /** Endereço do painel do cliente (ex.: https://wpp.prismax.tech/painel). Libera CORS com cookie para essa origem. */
  PANEL_URL: z.string().url().optional(),
  /** Segredo do painel: cifra o link do conector guardado e assina sessões. 32+ caracteres. */
  PANEL_SECRET: z.string().min(32, "PANEL_SECRET precisa de 32+ caracteres (use: openssl rand -hex 32)").optional(),
  /** Endereço do site que vende o plano, para pedir o cancelamento da assinatura (ex.: https://wpp.prismax.tech). */
  SITE_URL: z.string().url().optional(),
  /** Resend: e-mails de acesso, boas-vindas e avisos. Sem chave, nada é enviado. */
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().default("WhatsApp Voice MCP <conector@avisos.prismax.tech>"),
  EMAIL_REPLY_TO: z.string().optional(),
  /** Entrar com Google no painel e na autorização (Google Cloud > Credenciais > ID do cliente OAuth, tipo Web). */
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  /** Recebe por e-mail os avisos de operação (novo cliente, atraso, cancelamento). */
  OPERATOR_EMAIL: z.string().email().optional(),

  DATA_DIR: z.string().default("./data"),
  TZ: z.string().default("America/Sao_Paulo"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

export type RawConfig = z.infer<typeof EnvSchema>;

export type Config = Omit<RawConfig, "ENFORCE_USAGE_LIMITS"> & {
  ENFORCE_USAGE_LIMITS: boolean;
  allowedRecipients: string[];
  blockedRecipients: string[];
  reminderMinutes: number[];
  corsOrigins: string[];
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const clean = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v !== ""));
  const parsed = EnvSchema.safeParse(clean);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Configuração inválida:\n${lines.join("\n")}`);
  }
  const c = parsed.data;
  const list = (s?: string) =>
    (s ?? "")
      .split(",")
      .map((x) => x.replace(/\D/g, ""))
      .filter(Boolean);

  if (c.WHATSAPP_PROVIDER === "evolution" && (!c.EVOLUTION_URL || !c.EVOLUTION_API_KEY)) {
    throw new Error("Com WHATSAPP_PROVIDER=evolution, defina EVOLUTION_URL e EVOLUTION_API_KEY.");
  }
  if (c.WHATSAPP_PROVIDER === "uazapi" && !c.UAZAPI_URL) {
    throw new Error("Com WHATSAPP_PROVIDER=uazapi, defina UAZAPI_URL (e UAZAPI_ADMIN_TOKEN para conectar números).");
  }
  if (c.MODE === "local" && c.MCP_TRANSPORT === "http" && !c.MCP_AUTH_TOKEN) {
    throw new Error("No modo HTTP, MCP_AUTH_TOKEN é obrigatório. Gere com: openssl rand -hex 32");
  }
  if (c.MODE === "hosted" && c.MCP_TRANSPORT !== "http") {
    throw new Error("MODE=hosted só funciona com MCP_TRANSPORT=http.");
  }
  if (c.MODE === "hosted" && !c.PUBLIC_URL) {
    throw new Error("MODE=hosted pede PUBLIC_URL (o endereço público do conector, com https).");
  }
  if (c.TTS_PROVIDER === "elevenlabs" && !c.ELEVENLABS_API_KEY) {
    throw new Error("TTS_PROVIDER=elevenlabs pede ELEVENLABS_API_KEY.");
  }
  if (c.TTS_PROVIDER === "fish" && !c.FISH_API_KEY) {
    throw new Error("TTS_PROVIDER=fish pede FISH_API_KEY (conta gratuita em fish.audio).");
  }
  if (c.STT_PROVIDER === "elevenlabs" && !c.ELEVENLABS_API_KEY) {
    throw new Error("STT_PROVIDER=elevenlabs pede ELEVENLABS_API_KEY.");
  }
  const reminderMinutes = c.REMINDER_MINUTES_BEFORE.split(",")
    .map((x) => Number(x.trim()))
    .filter((x) => Number.isFinite(x) && x > 0 && x <= 60 * 24 * 7);
  return {
    ...c,
    ENFORCE_USAGE_LIMITS: c.ENFORCE_USAGE_LIMITS ?? c.MODE === "hosted",
    allowedRecipients: list(c.ALLOWED_RECIPIENTS),
    blockedRecipients: list(c.BLOCKED_RECIPIENTS),
    reminderMinutes,
    corsOrigins: (c.CORS_ORIGINS ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
    OWNER_PHONE: c.OWNER_PHONE?.replace(/\D/g, "") || undefined,
  };
}
