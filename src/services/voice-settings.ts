import { type JsonStore } from "../util/store.js";

export interface VoiceSettings {
  vozId?: string;
  nome?: string;
  clonada?: boolean;
  consentimentoEm?: string;
  atualizadoEm?: string;
}

export class VoiceSettingsService {
  constructor(
    private readonly store: JsonStore<VoiceSettings>,
    private readonly fallback?: string,
  ) {}

  async get(): Promise<VoiceSettings> {
    return this.store.read();
  }

  async current(): Promise<string | undefined> {
    return (await this.store.read()).vozId ?? this.fallback;
  }

  async set(v: VoiceSettings): Promise<void> {
    await this.store.write({ ...v, atualizadoEm: new Date().toISOString() });
  }
}
