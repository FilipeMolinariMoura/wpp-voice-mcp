import { readFile } from "node:fs/promises";
import { join, normalize as normPath } from "node:path";
import type { WhatsAppProvider } from "../providers/whatsapp/types.js";
import type { TtsProvider, VoiceTuning } from "../providers/voice/types.js";
import type { Outbox, Draft, DraftItem } from "./outbox.js";
import type { RateLimiter } from "./rate-limiter.js";
import type { UsageMeter } from "./usage.js";
import type { AuditLog } from "./audit.js";
import type { NumberRegistry } from "./numbers.js";
import { ref } from "./numbers.js";
import { KeyedQueue, sleep as realSleep } from "../util/async.js";
import { recordingDelayMs, typingDelayMs } from "../domain/humanize.js";
import { describeRecipient } from "../domain/recipients.js";
import { UserFacingError } from "../errors.js";
import { log } from "../logger.js";

export interface SenderDeps {
  wa: WhatsAppProvider;
  tts: TtsProvider;
  numbers: NumberRegistry;
  outbox: Outbox;
  limiter: RateLimiter;
  usage: UsageMeter;
  audit: AuditLog;
  dataDir: string;
  typing: boolean;
  dryRun: boolean;
  /** Voz padrão do dono (clonada ou escolhida). */
  voice: () => Promise<string | undefined>;
  /** Ajustes aprovados para a voz (ritmo, estabilidade). Opcional. */
  voiceTuning?: (voiceId?: string) => Promise<VoiceTuning | undefined>;
  queue?: KeyedQueue;
  clock?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  rng?: () => number;
}

export interface SendReport {
  rascunho: string;
  status: Draft["status"];
  enviados: number;
  falhas: number;
  pendentes: number;
  agendadoPara?: string;
  motivo?: string;
  linhas: string[];
}

/** Fila global de envio por instância: nunca duas mensagens ao mesmo tempo pelo mesmo número. */
const sharedQueue = new KeyedQueue();

export class Sender {
  private readonly queue: KeyedQueue;
  private readonly clock: () => Date;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly rng: () => number;

  constructor(private readonly d: SenderDeps) {
    this.queue = d.queue ?? sharedQueue;
    this.clock = d.clock ?? (() => new Date());
    this.sleep = d.sleep ?? realSleep;
    this.rng = d.rng ?? Math.random;
  }

  /** Envia em segundo plano (envio em massa): devolve na hora, o progresso fica no rascunho. */
  sendInBackground(id: string): void {
    void this.send(id).catch((err) =>
      log.error("falha no envio em segundo plano", { rascunho: id, erro: (err as Error).message }),
    );
  }

  async send(id: string): Promise<SendReport> {
    const first = await this.d.outbox.get(id);
    return this.queue.run(first.instancia, () => this.run(first.id));
  }

  private async run(id: string): Promise<SendReport> {
    const draft = await this.d.outbox.update(id, (x) => {
      if (!["pendente", "agendado", "parcial"].includes(x.status)) {
        throw new UserFacingError(`O rascunho ${x.id} está "${x.status}" e não pode ser enviado.`, "rascunho_invalido");
      }
      x.status = "enviando";
      delete x.agendadoPara;
      delete x.motivoAgendamento;
    });
    const entry = await this.d.numbers.get(draft.numero);
    const inst = ref(entry);
    const lines: string[] = [];
    let stopped: { retryAt: Date; reason: string } | null = null;
    let usageStop: string | null = null;

    for (let i = 0; i < draft.itens.length; i++) {
      const item = draft.itens[i]!;
      if (item.status !== "pendente") continue;
      const check = await this.d.limiter.check(inst.name);
      if (!check.ok) {
        stopped = { retryAt: check.retryAt, reason: check.reason };
        break;
      }
      if (check.waitMs > 0) await this.sleep(check.waitMs);
      try {
        await this.d.usage.ensure("envios", 1);
      } catch (err) {
        usageStop = (err as Error).message;
        break;
      }
      try {
        const msgId = await this.deliver(inst, item);
        await this.d.limiter.record(inst.name);
        await this.d.usage.add("envios", 1);
        await this.d.outbox.update(draft.id, (x) => {
          const it = x.itens[i]!;
          it.status = "enviado";
          it.enviadoEm = this.clock().toISOString();
          it.idMensagem = msgId;
        });
        lines.push(`✓ ${describeRecipient(item.para)}`);
        await this.d.audit.write({
          acao: "envio",
          rascunho: draft.id,
          destino: item.para.phone ?? item.para.jid,
          tipo: item.formato,
          status: this.d.dryRun ? "simulado" : "enviado",
          texto: item.texto,
        });
      } catch (err) {
        const msg = err instanceof UserFacingError ? err.message : (err as Error).message;
        await this.d.outbox.update(draft.id, (x) => {
          const it = x.itens[i]!;
          it.status = "falhou";
          it.erro = msg.slice(0, 300);
        });
        lines.push(`✗ ${describeRecipient(item.para)}: ${msg}`);
        await this.d.audit.write({
          acao: "envio",
          rascunho: draft.id,
          destino: item.para.phone ?? item.para.jid,
          tipo: item.formato,
          status: "falhou",
          detalhe: msg.slice(0, 200),
        });
        if (err instanceof UserFacingError && err.code === "limite_do_plano") {
          usageStop = msg;
          break;
        }
      }
    }

    const final = await this.d.outbox.update(draft.id, (x) => {
      const sent = x.itens.filter((it) => it.status === "enviado").length;
      const failed = x.itens.filter((it) => it.status === "falhou").length;
      const pending = x.itens.filter((it) => it.status === "pendente").length;
      if (pending && stopped) {
        x.status = "agendado";
        x.agendadoPara = stopped.retryAt.toISOString();
        x.motivoAgendamento = `continua sozinho por causa do ${stopped.reason}`;
      } else if (pending) x.status = "parcial";
      else if (failed && sent) x.status = "parcial";
      else if (failed) x.status = "falhou";
      else x.status = "enviado";
    });
    const count = (s: string) => final.itens.filter((it) => it.status === s).length;
    return {
      rascunho: final.id,
      status: final.status,
      enviados: count("enviado"),
      falhas: count("falhou"),
      pendentes: count("pendente"),
      agendadoPara: final.agendadoPara,
      motivo: final.motivoAgendamento ?? usageStop ?? undefined,
      linhas: lines,
    };
  }

  private async deliver(inst: { name: string; token?: string }, item: DraftItem): Promise<string | undefined> {
    const to = item.para.jid;
    if (item.formato === "texto") {
      const text = item.texto ?? "";
      const delayMs = this.d.typing ? typingDelayMs(text, {}, this.rng) : undefined;
      if (this.d.dryRun) return "simulado";
      return (await this.d.wa.sendText(inst, to, text, { delayMs })).id;
    }
    if (item.formato === "audio") {
      const text = item.texto ?? "";
      await this.d.usage.ensure("tts_caracteres", text.length);
      const voice = item.voz ?? (await this.d.voice());
      if (this.d.dryRun) return "simulado";
      const { audio } = await this.d.tts.synthesize(text, voice, await this.d.voiceTuning?.(voice));
      await this.d.usage.add("tts_caracteres", text.length);
      const delayMs = this.d.typing ? recordingDelayMs(text, this.rng) : undefined;
      return (await this.d.wa.sendAudio(inst, to, audio.toString("base64"), { delayMs })).id;
    }
    const m = item.midia!;
    let media = m.valor;
    if (m.origem === "arquivo") {
      const path = normPath(join(this.d.dataDir, m.valor));
      if (!path.startsWith(normPath(this.d.dataDir))) throw new Error("Caminho de arquivo inválido.");
      media = (await readFile(path)).toString("base64");
    }
    if (this.d.dryRun) return "simulado";
    const delayMs = this.d.typing
      ? typingDelayMs(item.legenda ?? "", { minMs: 800, maxMs: 3000 }, this.rng)
      : undefined;
    return (
      await this.d.wa.sendMedia(inst, {
        to,
        kind: m.tipo,
        media,
        mimetype: m.mimetype,
        fileName: m.nomeArquivo,
        caption: item.legenda,
        delayMs,
      })
    ).id;
  }
}
