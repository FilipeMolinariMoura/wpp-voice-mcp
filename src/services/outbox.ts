import { type JsonStore } from "../util/store.js";
import { shortId } from "../util/ids.js";
import { UserFacingError } from "../errors.js";
import type { Recipient } from "../domain/recipients.js";

export type DraftKind = "texto" | "audio" | "arquivo" | "massa";
export type DraftStatus =
  "pendente" | "enviando" | "agendado" | "enviado" | "parcial" | "descartado" | "expirado" | "falhou";
export type ItemStatus = "pendente" | "enviado" | "falhou";

export interface DraftMedia {
  /** url: link público; arquivo: caminho dentro de DATA_DIR. */
  origem: "url" | "arquivo";
  valor: string;
  tipo: "image" | "video" | "document" | "audio";
  mimetype?: string;
  nomeArquivo?: string;
}

export interface DraftItem {
  para: Recipient;
  formato: "texto" | "audio" | "arquivo";
  texto?: string;
  legenda?: string;
  midia?: DraftMedia;
  voz?: string;
  status: ItemStatus;
  erro?: string;
  enviadoEm?: string;
  idMensagem?: string;
}

export interface Draft {
  id: string;
  criadoEm: string;
  expiraEm: string;
  numero: string;
  instancia: string;
  origem: "assistente" | "atendente" | "agenda";
  tipo: DraftKind;
  itens: DraftItem[];
  status: DraftStatus;
  agendadoPara?: string;
  motivoAgendamento?: string;
  responderA?: string;
  descricao?: string;
}

export interface OutboxData {
  rascunhos: Draft[];
}

export function normalizeDraftId(id: string): string {
  const t = id.trim().toLowerCase().replace(/^#/, "");
  return t.startsWith("r-") ? t : `r-${t}`;
}

/** Caixa de saída: todo envio nasce como rascunho e só sai depois da confirmação. */
export class Outbox {
  constructor(
    private readonly store: JsonStore<OutboxData>,
    private readonly ttlMinutes: number,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async create(d: Omit<Draft, "id" | "criadoEm" | "expiraEm" | "status"> & { ttlMinutes?: number }): Promise<Draft> {
    const now = this.clock();
    const { ttlMinutes, ...rest } = d;
    const draft: Draft = {
      ...rest,
      id: shortId("r"),
      criadoEm: now.toISOString(),
      expiraEm: new Date(now.getTime() + (ttlMinutes ?? this.ttlMinutes) * 60_000).toISOString(),
      status: "pendente",
    };
    await this.store.update((s) => {
      s.rascunhos.push(draft);
      // guarda só os 500 mais recentes
      if (s.rascunhos.length > 500) s.rascunhos = s.rascunhos.slice(-500);
    });
    return draft;
  }

  async get(id: string): Promise<Draft> {
    const nid = normalizeDraftId(id);
    const d = (await this.store.read()).rascunhos.find((x) => x.id === nid);
    if (!d) throw new UserFacingError(`Não achei o rascunho ${nid}. Veja listar_rascunhos.`, "rascunho_inexistente");
    return d;
  }

  async update(id: string, fn: (d: Draft) => void): Promise<Draft> {
    const nid = normalizeDraftId(id);
    return this.store.update((s) => {
      const d = s.rascunhos.find((x) => x.id === nid);
      if (!d) throw new UserFacingError(`Não achei o rascunho ${nid}.`, "rascunho_inexistente");
      fn(d);
      return d;
    });
  }

  async list(statuses?: DraftStatus[]): Promise<Draft[]> {
    await this.expireOld();
    const all = (await this.store.read()).rascunhos;
    return statuses ? all.filter((d) => statuses.includes(d.status)) : all;
  }

  /** Rascunhos pendentes vencidos viram "expirado". Agendados não expiram. */
  async expireOld(): Promise<number> {
    const now = this.clock().getTime();
    const data = await this.store.read();
    const stale = data.rascunhos.filter((d) => d.status === "pendente" && Date.parse(d.expiraEm) < now);
    if (!stale.length) return 0;
    await this.store.update((s) => {
      for (const d of s.rascunhos) if (d.status === "pendente" && Date.parse(d.expiraEm) < now) d.status = "expirado";
    });
    return stale.length;
  }

  async due(now: Date): Promise<Draft[]> {
    const all = (await this.store.read()).rascunhos;
    return all.filter((d) => d.status === "agendado" && d.agendadoPara && Date.parse(d.agendadoPara) <= now.getTime());
  }
}
