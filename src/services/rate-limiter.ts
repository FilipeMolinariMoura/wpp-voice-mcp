import { type JsonStore } from "../util/store.js";

export interface RateLimits {
  perHour: number;
  perDay: number;
  minIntervalMs: number;
  jitterMs: number;
}

export type RateCheck = { ok: true; waitMs: number } | { ok: false; reason: string; retryAt: Date };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * Limite de envios por número: por hora, por dia e intervalo mínimo com variação
 * aleatória entre uma mensagem e outra. O histórico fica em disco e sobrevive a reinícios.
 */
export class RateLimiter {
  constructor(
    private readonly store: JsonStore<{ envios: Record<string, number[]> }>,
    readonly limits: RateLimits,
    private readonly clock: () => Date = () => new Date(),
    private readonly rng: () => number = Math.random,
  ) {}

  private recent(list: number[] | undefined, now: number): number[] {
    return (list ?? []).filter((t) => now - t < DAY).sort((a, b) => a - b);
  }

  async check(instance: string): Promise<RateCheck> {
    const now = this.clock().getTime();
    const data = await this.store.read();
    const day = this.recent(data.envios[instance], now);
    const hour = day.filter((t) => now - t < HOUR);
    if (day.length >= this.limits.perDay) {
      return {
        ok: false,
        reason: `limite de ${this.limits.perDay} envios por dia`,
        retryAt: new Date(day[0]! + DAY + 1000),
      };
    }
    if (hour.length >= this.limits.perHour) {
      return {
        ok: false,
        reason: `limite de ${this.limits.perHour} envios por hora`,
        retryAt: new Date(hour[0]! + HOUR + 1000),
      };
    }
    const last = day[day.length - 1];
    const jitter = Math.round(this.rng() * this.limits.jitterMs);
    const waitMs = last === undefined ? 0 : Math.max(0, last + this.limits.minIntervalMs + jitter - now);
    return { ok: true, waitMs };
  }

  async record(instance: string): Promise<void> {
    const now = this.clock().getTime();
    await this.store.update((d) => {
      const list = this.recent(d.envios[instance], now);
      list.push(now);
      d.envios[instance] = list;
    });
  }

  async usage(
    instance: string,
  ): Promise<{ ultimaHora: number; ultimas24h: number; restanteHora: number; restanteDia: number }> {
    const now = this.clock().getTime();
    const day = this.recent((await this.store.read()).envios[instance], now);
    const hour = day.filter((t) => now - t < HOUR).length;
    return {
      ultimaHora: hour,
      ultimas24h: day.length,
      restanteHora: Math.max(0, this.limits.perHour - hour),
      restanteDia: Math.max(0, this.limits.perDay - day.length),
    };
  }
}
