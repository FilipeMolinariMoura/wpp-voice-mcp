import { type JsonStore } from "../util/store.js";
import { shortId } from "../util/ids.js";
import { chunkText, truncate } from "../util/text.js";
import { bm25Search, type Hit } from "../domain/bm25.js";
import { UserFacingError } from "../errors.js";

export interface Profile {
  quemSou?: string;
  negocio?: string;
  tom?: string;
  servicos?: string;
  precos?: string;
  horarios?: string;
  links?: string;
  endereco?: string;
  extras?: string;
  atualizadoEm?: string;
}

export const PROFILE_LABELS: Record<keyof Omit<Profile, "atualizadoEm">, string> = {
  quemSou: "Quem sou",
  negocio: "Negócio",
  tom: "Tom de voz",
  servicos: "Serviços e produtos",
  precos: "Preços",
  horarios: "Horários",
  links: "Links",
  endereco: "Endereço",
  extras: "Outras informações",
};

export interface KbDoc {
  id: string;
  titulo: string;
  origem: "texto" | "url" | "pdf";
  fonte?: string;
  criadoEm: string;
  caracteres: number;
  trechos: string[];
}

export interface KnowledgeData {
  perfil: Profile;
  documentos: KbDoc[];
}

/** Perfil do dono + base de conhecimento com busca local (BM25). */
export class KnowledgeService {
  constructor(
    private readonly store: JsonStore<KnowledgeData>,
    private readonly maxDocs: number,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async profile(): Promise<Profile> {
    return (await this.store.read()).perfil;
  }

  async setProfile(patch: Partial<Profile>): Promise<Profile> {
    return this.store.update((d) => {
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined) continue;
        const key = k as keyof Profile;
        if (v === "") delete d.perfil[key];
        else d.perfil[key] = v;
      }
      d.perfil.atualizadoEm = this.clock().toISOString();
      return d.perfil;
    });
  }

  profileText(p: Profile): string {
    const lines = (Object.keys(PROFILE_LABELS) as (keyof typeof PROFILE_LABELS)[])
      .filter((k) => p[k])
      .map((k) => `${PROFILE_LABELS[k]}: ${p[k]}`);
    return lines.length ? lines.join("\n") : "";
  }

  async add(titulo: string, texto: string, origem: KbDoc["origem"], fonte?: string): Promise<KbDoc> {
    const clean = texto.replace(/\r/g, "").trim();
    if (clean.length < 20) throw new UserFacingError("Texto curto demais para a base de conhecimento.", "texto_curto");
    const doc: KbDoc = {
      id: shortId("d"),
      titulo: truncate(titulo.trim() || clean.split("\n")[0]!, 80),
      origem,
      fonte,
      criadoEm: this.clock().toISOString(),
      caracteres: clean.length,
      trechos: chunkText(clean, 900),
    };
    await this.store.update((d) => {
      if (d.documentos.length >= this.maxDocs) {
        throw new UserFacingError(
          `A base já tem ${this.maxDocs} documentos. Remova algum com base_remover.`,
          "base_cheia",
        );
      }
      d.documentos.push(doc);
    });
    return doc;
  }

  async list(): Promise<KbDoc[]> {
    return (await this.store.read()).documentos;
  }

  async get(id: string): Promise<KbDoc> {
    const nid = id.startsWith("d-") ? id : `d-${id}`;
    const d = (await this.store.read()).documentos.find((x) => x.id === nid);
    if (!d) throw new UserFacingError(`Não achei o documento ${nid}.`, "documento_inexistente");
    return d;
  }

  async remove(id: string): Promise<KbDoc> {
    const doc = await this.get(id);
    await this.store.update((d) => {
      d.documentos = d.documentos.filter((x) => x.id !== doc.id);
    });
    return doc;
  }

  async search(query: string, limit = 5): Promise<Hit<{ docId: string; titulo: string }>[]> {
    const docs = (await this.store.read()).documentos.flatMap((d) =>
      d.trechos.map((t, i) => ({
        id: `${d.id}#${i}`,
        text: `${d.titulo}\n${t}`,
        meta: { docId: d.id, titulo: d.titulo },
      })),
    );
    return bm25Search(docs, query, limit);
  }
}
