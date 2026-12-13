import { join, resolve } from "node:path";
import type { Config } from "./config.js";
import { createContext, type AppContext, type Providers } from "./context.js";
import { createWhatsAppProvider } from "./providers/whatsapp/index.js";
import { createStt, createTts } from "./providers/voice/index.js";
import { OpenRouterClient } from "./providers/ai/openrouter.js";
import { parseNumbersEnv } from "./services/numbers.js";
import { TenantRegistry, type Tenant } from "./hosted/tenants.js";
import { ProvisioningService } from "./hosted/provisioning.js";
import { Cipher } from "./hosted/cipher.js";
import { Mailer } from "./hosted/email.js";
import { SessionStore } from "./hosted/sessions.js";

export function createProviders(config: Config): Providers {
  const or = new OpenRouterClient({
    apiKey: config.OPENROUTER_API_KEY,
    baseUrl: config.OPENROUTER_BASE_URL,
    appUrl: config.OPENROUTER_APP_URL,
    appName: config.OPENROUTER_APP_NAME,
    chatModel: config.ATTENDANT_MODEL,
    imageModel: config.IMAGE_MODEL,
    videoModel: config.VIDEO_MODEL,
  });
  return {
    wa: createWhatsAppProvider(config),
    tts: createTts(config),
    stt: createStt(config),
    llm: or,
    images: or.asImageProvider(),
    video: or.asVideoProvider(),
  };
}

/** Guarda os contextos: um só no modo local, um por cliente no modo hospedado. */
export class Runtime {
  readonly tenants?: TenantRegistry;
  readonly provisioning?: ProvisioningService;
  readonly sessions?: SessionStore;
  readonly mailer?: Mailer;
  private local?: AppContext;
  private cache = new Map<string, { stamp: string; ctx: AppContext }>();

  constructor(
    readonly config: Config,
    readonly providers: Providers = createProviders(config),
    private readonly extra: Partial<
      Pick<Parameters<typeof createContext>[2], "clock" | "sleep" | "rng" | "queue">
    > = {},
  ) {
    if (config.MODE === "hosted") {
      const cipher = config.PANEL_SECRET ? new Cipher(config.PANEL_SECRET) : undefined;
      this.tenants = new TenantRegistry(resolve(config.DATA_DIR), undefined, cipher);
      this.mailer = new Mailer(config);
      this.sessions = new SessionStore(resolve(config.DATA_DIR), this.tenants);
      this.provisioning = new ProvisioningService(
        config,
        this.tenants,
        providers.wa,
        fetch,
        this.mailer,
        this.sessions,
      );
    }
  }

  localContext(): AppContext {
    this.local ??= createContext(this.config, this.providers, {
      tenantId: "local",
      dataDir: join(resolve(this.config.DATA_DIR), "local"),
      numbers: parseNumbersEnv(this.config.WHATSAPP_NUMBERS),
      allowAddNumbers: true,
      ownerPhone: this.config.OWNER_PHONE,
      ...this.extra,
    });
    return this.local;
  }

  tenantContext(t: Tenant): AppContext {
    const stamp = `${t.atualizadoEm}:${t.instancia ?? ""}`;
    const hit = this.cache.get(t.id);
    if (hit && hit.stamp === stamp) return hit.ctx;
    const ctx = createContext(this.config, this.providers, {
      tenantId: t.id,
      tenantName: t.nome,
      dataDir: this.tenants!.dataDir(t.id),
      numbers: t.instancia
        ? [{ apelido: "principal", instancia: t.instancia, token: t.instanciaToken, telefone: t.telefone }]
        : [],
      allowAddNumbers: false,
      ownerPhone: t.telefone,
      limits: t.limites,
      voiceFallback: t.vozId,
      ...this.extra,
    });
    this.cache.set(t.id, { stamp, ctx });
    return ctx;
  }

  async activeContexts(): Promise<AppContext[]> {
    if (this.config.MODE === "local") return [this.localContext()];
    return (await this.tenants!.list())
      .filter((t) => t.estado === "ativo" && t.instancia)
      .map((t) => this.tenantContext(t));
  }
}
