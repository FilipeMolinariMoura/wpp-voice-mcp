import type { Config } from "../../config.js";
import { EvolutionProvider } from "./evolution.js";
import { UazapiProvider } from "./uazapi.js";
import type { WhatsAppProvider } from "./types.js";

export function createWhatsAppProvider(config: Config): WhatsAppProvider {
  if (config.WHATSAPP_PROVIDER === "uazapi") return new UazapiProvider(config.UAZAPI_URL!, config.UAZAPI_ADMIN_TOKEN);
  return new EvolutionProvider(config.EVOLUTION_URL!, config.EVOLUTION_API_KEY!);
}

export type * from "./types.js";
