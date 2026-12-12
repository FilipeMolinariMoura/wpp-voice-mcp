import { type JsonStore } from "../util/store.js";
import { shortId } from "../util/ids.js";

export interface ContactNote {
  id: string;
  texto: string;
  em: string;
}

export interface NotesData {
  contatos: Record<string, { nome?: string; notas: ContactNote[] }>;
}

/** Anotações por contato ("prefere áudio", "cliente desde 2022"). Chave: telefone ou id do grupo. */
export class NotesService {
  constructor(
    private readonly store: JsonStore<NotesData>,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async add(key: string, nome: string | undefined, texto: string): Promise<ContactNote> {
    const note = { id: shortId("n"), texto: texto.trim(), em: this.clock().toISOString() };
    await this.store.update((d) => {
      const c = (d.contatos[key] ??= { notas: [] });
      if (nome) c.nome = nome;
      c.notas.push(note);
      if (c.notas.length > 100) c.notas = c.notas.slice(-100);
    });
    return note;
  }

  async get(key: string): Promise<{ nome?: string; notas: ContactNote[] } | undefined> {
    return (await this.store.read()).contatos[key];
  }

  async all(): Promise<NotesData["contatos"]> {
    return (await this.store.read()).contatos;
  }

  async remove(key: string, noteId: string): Promise<boolean> {
    return this.store.update((d) => {
      const c = d.contatos[key];
      if (!c) return false;
      const before = c.notas.length;
      c.notas = c.notas.filter((n) => n.id !== noteId);
      return c.notas.length < before;
    });
  }
}
