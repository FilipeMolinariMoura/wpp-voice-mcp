import { type JsonStore } from "../util/store.js";
import { randomToken, shortId } from "../util/ids.js";
import { UserFacingError } from "../errors.js";
import { buildIcs } from "../domain/ics.js";

export interface Appointment {
  id: string;
  titulo: string;
  inicio: string;
  fim: string;
  contato?: { nome: string; telefone?: string; jid: string };
  local?: string;
  notas?: string;
  lembretesMinutos: number[];
  lembretesEnviados: number[];
  status: "ativo" | "cancelado";
  criadoEm: string;
  atualizadoEm: string;
}

export interface AgendaData {
  compromissos: Appointment[];
  segredoIcs?: string;
}

/** Agenda simples, com lembretes no WhatsApp do dono e feed .ics para assinar. */
export class AgendaService {
  constructor(
    private readonly store: JsonStore<AgendaData>,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async create(
    a: Omit<Appointment, "id" | "status" | "criadoEm" | "atualizadoEm" | "lembretesEnviados">,
  ): Promise<Appointment> {
    if (Date.parse(a.fim) <= Date.parse(a.inicio))
      throw new UserFacingError("O fim precisa ser depois do início.", "data_invalida");
    const now = this.clock().toISOString();
    const appt: Appointment = {
      ...a,
      id: shortId("c"),
      status: "ativo",
      lembretesEnviados: [],
      criadoEm: now,
      atualizadoEm: now,
    };
    await this.store.update((d) => {
      d.compromissos.push(appt);
    });
    return appt;
  }

  async get(id: string): Promise<Appointment> {
    const nid = id.trim().toLowerCase().startsWith("c-") ? id.trim().toLowerCase() : `c-${id.trim().toLowerCase()}`;
    const a = (await this.store.read()).compromissos.find((x) => x.id === nid);
    if (!a) throw new UserFacingError(`Não achei o compromisso ${nid}. Veja listar_agenda.`, "compromisso_inexistente");
    return a;
  }

  async list(from: Date, to: Date, includeCancelled = false): Promise<Appointment[]> {
    return (await this.store.read()).compromissos
      .filter(
        (a) =>
          (includeCancelled || a.status === "ativo") &&
          Date.parse(a.fim) >= from.getTime() &&
          Date.parse(a.inicio) <= to.getTime(),
      )
      .sort((a, b) => Date.parse(a.inicio) - Date.parse(b.inicio));
  }

  /** Compromissos que se sobrepõem ao intervalo (para avisar de conflito). */
  async conflicts(inicio: Date, fim: Date, ignoreId?: string): Promise<Appointment[]> {
    return (await this.store.read()).compromissos.filter(
      (a) =>
        a.status === "ativo" &&
        a.id !== ignoreId &&
        Date.parse(a.inicio) < fim.getTime() &&
        Date.parse(a.fim) > inicio.getTime(),
    );
  }

  async move(id: string, inicio: Date, fim: Date): Promise<Appointment> {
    const a = await this.get(id);
    if (fim <= inicio) throw new UserFacingError("O fim precisa ser depois do início.", "data_invalida");
    return this.store.update((d) => {
      const x = d.compromissos.find((c) => c.id === a.id)!;
      x.inicio = inicio.toISOString();
      x.fim = fim.toISOString();
      x.lembretesEnviados = [];
      x.atualizadoEm = this.clock().toISOString();
      return x;
    });
  }

  async cancel(id: string): Promise<Appointment> {
    const a = await this.get(id);
    return this.store.update((d) => {
      const x = d.compromissos.find((c) => c.id === a.id)!;
      x.status = "cancelado";
      x.atualizadoEm = this.clock().toISOString();
      return x;
    });
  }

  /** Lembretes que já deveriam ter saído e ainda não saíram (até 6 h de atraso). */
  async dueReminders(now: Date): Promise<{ appt: Appointment; minutos: number }[]> {
    const out: { appt: Appointment; minutos: number }[] = [];
    for (const a of (await this.store.read()).compromissos) {
      if (a.status !== "ativo") continue;
      const start = Date.parse(a.inicio);
      for (const m of a.lembretesMinutos) {
        const at = start - m * 60_000;
        if (
          at <= now.getTime() &&
          now.getTime() - at < 6 * 3_600_000 &&
          now.getTime() < start &&
          !a.lembretesEnviados.includes(m)
        ) {
          out.push({ appt: a, minutos: m });
        }
      }
    }
    return out;
  }

  async markReminded(id: string, minutos: number): Promise<void> {
    await this.store.update((d) => {
      const x = d.compromissos.find((c) => c.id === id);
      if (x && !x.lembretesEnviados.includes(minutos)) x.lembretesEnviados.push(minutos);
    });
  }

  /** Segredo do link .ics (criado na primeira vez). */
  async icsSecret(): Promise<string> {
    return this.store.update((d) => (d.segredoIcs ??= randomToken(24)));
  }

  /** Lê o segredo sem criar (para conferir o link). */
  async peekIcsSecret(): Promise<string | undefined> {
    return (await this.store.read()).segredoIcs;
  }

  async ics(calName: string): Promise<string> {
    const since = this.clock().getTime() - 90 * 86_400_000;
    const items = (await this.store.read()).compromissos.filter((a) => Date.parse(a.fim) >= since);
    return buildIcs(
      items.map((a) => ({
        uid: `${a.id}@whatsapp-voice-mcp`,
        start: new Date(a.inicio),
        end: new Date(a.fim),
        summary: a.contato ? `${a.titulo} · ${a.contato.nome}` : a.titulo,
        description: a.notas,
        location: a.local,
        updatedAt: new Date(a.atualizadoEm),
        cancelled: a.status === "cancelado",
      })),
      calName,
      this.clock(),
    );
  }
}
