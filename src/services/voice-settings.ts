import { type JsonStore } from "../util/store.js";
import { UserFacingError } from "../errors.js";
import type { VoiceTuning } from "../providers/voice/types.js";

/** Voz recém-criada que o dono ainda está ouvindo. Só vale nos envios depois de aprovada. */
export interface VoiceDraft {
  vozId: string;
  criadaEm: string;
  consentimentoEm: string;
}

/** O que já foi gasto no treino do mês (separado do limite de áudio do plano). */
export interface TrainingUse {
  mes: string;
  criacoes: number;
  previas: number;
  caracteres: number;
}

export interface VoiceSettings {
  vozId?: string;
  nome?: string;
  clonada?: boolean;
  consentimentoEm?: string;
  atualizadoEm?: string;
  ajustes?: VoiceTuning;
  teste?: VoiceDraft;
  treino?: TrainingUse;
}

/** Teto do treino por cliente e por mês: 2.000 caracteres custam perto de US$ 0,33 na ElevenLabs. */
export const TRAINING_LIMITS = { criacoes: 3, previas: 15, caracteres: 2000, frase: 120 } as const;

export const VOICE_STYLES = {
  natural: { estabilidade: 0.45, semelhanca: 0.85, estilo: 0.15, velocidade: 1 },
  animada: { estabilidade: 0.3, semelhanca: 0.85, estilo: 0.35, velocidade: 1.06 },
  calma: { estabilidade: 0.6, semelhanca: 0.85, estilo: 0.05, velocidade: 0.94 },
} as const satisfies Record<string, VoiceTuning>;

const clamp = (v: unknown, min: number, max: number, fallback: number) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : fallback;
  return Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
};

/** Aceita o que vier do navegador e devolve só valores seguros para o provedor. */
export function cleanTuning(x: unknown): VoiceTuning {
  const a = (x && typeof x === "object" ? x : {}) as Partial<VoiceTuning>;
  const n = VOICE_STYLES.natural;
  return {
    estabilidade: clamp(a.estabilidade, 0.2, 0.8, n.estabilidade),
    semelhanca: clamp(a.semelhanca, 0.5, 1, n.semelhanca),
    estilo: clamp(a.estilo, 0, 0.5, n.estilo),
    velocidade: clamp(a.velocidade, 0.85, 1.15, n.velocidade),
  };
}

export class VoiceSettingsService {
  constructor(
    private readonly store: JsonStore<VoiceSettings>,
    private readonly fallback?: string,
    private readonly month: () => string = () => new Date().toISOString().slice(0, 7),
  ) {}

  async get(): Promise<VoiceSettings> {
    return this.store.read();
  }

  async current(): Promise<string | undefined> {
    return (await this.store.read()).vozId ?? this.fallback;
  }

  /** Ajustes aprovados pelo dono. Valem só para a voz dele, não para uma voz avulsa do provedor. */
  async tuningFor(voiceId?: string): Promise<VoiceTuning | undefined> {
    const v = await this.store.read();
    return v.ajustes && voiceId && v.vozId === voiceId ? v.ajustes : undefined;
  }

  /** Troca a voz em uso. O rascunho e o gasto do treino continuam guardados. */
  async set(v: Pick<VoiceSettings, "vozId" | "nome" | "clonada" | "consentimentoEm" | "ajustes">): Promise<void> {
    await this.store.update((d) => {
      d.vozId = v.vozId;
      d.nome = v.nome;
      d.clonada = v.clonada;
      d.consentimentoEm = v.consentimentoEm;
      d.ajustes = v.ajustes;
      d.atualizadoEm = new Date().toISOString();
    });
  }

  private use(d: VoiceSettings): TrainingUse {
    const mes = this.month();
    if (d.treino?.mes !== mes) d.treino = { mes, criacoes: 0, previas: 0, caracteres: 0 };
    return d.treino;
  }

  async remaining(): Promise<{ criacoes: number; previas: number }> {
    const u = this.use(await this.store.read());
    const chars = Math.floor((TRAINING_LIMITS.caracteres - u.caracteres) / TRAINING_LIMITS.frase);
    return {
      criacoes: Math.max(0, TRAINING_LIMITS.criacoes - u.criacoes),
      previas: Math.max(0, Math.min(TRAINING_LIMITS.previas - u.previas, chars)),
    };
  }

  /** Reserva antes de gastar: dois cliques juntos não passam do teto. */
  async reserveCreation(): Promise<void> {
    await this.store.update((d) => {
      const u = this.use(d);
      if (u.criacoes >= TRAINING_LIMITS.criacoes)
        throw new UserFacingError(
          "Você já usou as 3 criações de voz deste mês. A voz que você aprovou continua valendo. As chances voltam no dia 1º.",
          "limite_do_treino",
        );
      u.criacoes++;
    });
  }

  async reservePreview(chars: number): Promise<void> {
    await this.store.update((d) => {
      const u = this.use(d);
      if (u.previas >= TRAINING_LIMITS.previas || u.caracteres + chars > TRAINING_LIMITS.caracteres)
        throw new UserFacingError(
          "Acabaram as prévias deste mês. Aprove a versão de que você mais gostou: as prévias voltam no dia 1º.",
          "limite_do_treino",
        );
      u.previas++;
      u.caracteres += chars;
    });
  }

  /** Devolve a chance quando o provedor falhou: a pessoa não paga pelo nosso erro. */
  async refund(what: "criacao" | "previa", chars = 0): Promise<void> {
    await this.store.update((d) => {
      const u = this.use(d);
      if (what === "criacao") u.criacoes = Math.max(0, u.criacoes - 1);
      else {
        u.previas = Math.max(0, u.previas - 1);
        u.caracteres = Math.max(0, u.caracteres - chars);
      }
    });
  }

  /** Guarda a voz nova em teste e devolve a que estava em teste antes (para apagar no provedor). */
  async setDraft(draft: VoiceDraft): Promise<string | undefined> {
    return this.store.update((d) => {
      const old = d.teste?.vozId;
      d.teste = draft;
      return old;
    });
  }

  async dropDraft(): Promise<string | undefined> {
    return this.store.update((d) => {
      const old = d.teste?.vozId;
      delete d.teste;
      return old;
    });
  }

  /**
   * Aprova a voz em teste (ou só os ajustes da voz atual). Devolve a voz que saiu de uso, se for um clone.
   */
  async approve(ajustes: VoiceTuning): Promise<{ vozId: string; antiga?: string }> {
    return this.store.update((d) => {
      const nova = d.teste;
      if (!nova && !(d.clonada && d.vozId))
        throw new UserFacingError("Grave a sua voz antes de aprovar.", "sem_voz_em_teste");
      const antiga = nova && d.clonada && d.vozId !== nova.vozId ? d.vozId : undefined;
      if (nova) {
        d.vozId = nova.vozId;
        d.nome = "Sua voz";
        d.clonada = true;
        d.consentimentoEm = nova.consentimentoEm;
        delete d.teste;
      }
      d.ajustes = ajustes;
      d.atualizadoEm = new Date().toISOString();
      return { vozId: d.vozId!, antiga };
    });
  }
}
