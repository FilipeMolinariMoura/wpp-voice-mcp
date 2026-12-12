import { type JsonStore } from "../util/store.js";
import { UserFacingError } from "../errors.js";
import { monthKey } from "../util/time.js";

export type Metric = "tts_caracteres" | "atendente_respostas" | "imagens" | "videos" | "envios";

export const METRIC_LABEL: Record<Metric, string> = {
  tts_caracteres: "caracteres de áudio com voz",
  atendente_respostas: "respostas do atendente de IA",
  imagens: "imagens geradas",
  videos: "vídeos gerados",
  envios: "mensagens enviadas",
};

export interface UsageData {
  mes: string;
  uso: Partial<Record<Metric, number>>;
}

/** Medidor de consumo mensal. Limite 0 = sem limite. Só bloqueia quando enforce=true. */
export class UsageMeter {
  constructor(
    private readonly store: JsonStore<UsageData>,
    readonly limits: Record<Metric, number>,
    readonly enforce: boolean,
    private readonly tz: string,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  private async current(): Promise<UsageData> {
    const d = await this.store.read();
    const mes = monthKey(this.clock(), this.tz);
    return d.mes === mes ? d : { mes, uso: {} };
  }

  async ensure(metric: Metric, amount = 1): Promise<void> {
    if (!this.enforce) return;
    const limit = this.limits[metric];
    if (!limit) return;
    const used = (await this.current()).uso[metric] ?? 0;
    if (used + amount > limit) {
      const left = Math.max(0, limit - used);
      throw new UserFacingError(
        `Você chegou ao limite do plano deste mês em ${METRIC_LABEL[metric]} (${used} de ${limit}` +
          `${left ? `, faltam ${left}` : ""}). O limite renova no dia 1º. Se precisar de mais, fale com o suporte.`,
        "limite_do_plano",
      );
    }
  }

  async add(metric: Metric, amount = 1): Promise<void> {
    const mes = monthKey(this.clock(), this.tz);
    await this.store.update((d) => {
      if (d.mes !== mes) {
        d.mes = mes;
        d.uso = {};
      }
      d.uso[metric] = (d.uso[metric] ?? 0) + amount;
    });
  }

  async snapshot(): Promise<{
    mes: string;
    itens: { metrica: Metric; rotulo: string; uso: number; limite: number | null }[];
  }> {
    const d = await this.current();
    return {
      mes: d.mes,
      itens: (Object.keys(METRIC_LABEL) as Metric[]).map((m) => ({
        metrica: m,
        rotulo: METRIC_LABEL[m],
        uso: d.uso[m] ?? 0,
        limite: this.enforce && this.limits[m] ? this.limits[m] : null,
      })),
    };
  }
}
