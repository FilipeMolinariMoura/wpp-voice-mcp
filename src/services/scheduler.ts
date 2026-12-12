import type { AppContext } from "../context.js";
import { formatDateTime, formatTime } from "../util/time.js";
import { log } from "../logger.js";

/**
 * Roda a cada intervalo: envia mensagens agendadas (e continua envios em massa
 * que pararam no limite), manda lembretes da agenda e expira rascunhos velhos.
 */
export async function runSchedulerTick(ctx: AppContext): Promise<{ enviados: number; lembretes: number }> {
  const now = ctx.clock();
  let enviados = 0;
  let lembretes = 0;
  await ctx.outbox.expireOld();
  for (const d of await ctx.outbox.due(now)) {
    try {
      const antes = d.itens.filter((i) => i.status === "enviado").length;
      const r = await ctx.sender.send(d.id);
      enviados += Math.max(0, r.enviados - antes);
      if (r.status === "enviado" && d.origem === "assistente") {
        await ctx.notifyOwner(`✅ Mensagem agendada enviada (${d.id}): ${r.enviados} envio(s).`);
      }
    } catch (err) {
      log.warn("agendado falhou", { tenant: ctx.tenantId, rascunho: d.id, erro: (err as Error).message });
    }
  }
  for (const { appt, minutos } of await ctx.agenda.dueReminders(now)) {
    const start = new Date(appt.inicio);
    const quando = minutos >= 60 * 24 ? formatDateTime(start, ctx.config.TZ) : `às ${formatTime(start, ctx.config.TZ)}`;
    const com = appt.contato ? ` com ${appt.contato.nome}` : "";
    const onde = appt.local ? `\n📍 ${appt.local}` : "";
    const ok = await ctx.notifyOwner(`⏰ Lembrete: ${appt.titulo}${com} ${quando}.${onde}`);
    if (ok) {
      await ctx.agenda.markReminded(appt.id, minutos);
      lembretes++;
    }
  }
  return { enviados, lembretes };
}

export class Scheduler {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly contexts: () => Promise<AppContext[]>,
    private readonly extra?: () => Promise<void>,
  ) {}

  start(intervalMs = 30_000): void {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick(), intervalMs);
    this.timer.unref();
    void this.tick();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (const ctx of await this.contexts()) {
        try {
          await runSchedulerTick(ctx);
        } catch (err) {
          log.warn("agendador falhou", { tenant: ctx.tenantId, erro: (err as Error).message });
        }
      }
      if (this.extra) await this.extra();
    } catch (err) {
      log.error("agendador", { erro: (err as Error).message });
    } finally {
      this.running = false;
    }
  }
}
