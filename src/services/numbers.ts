import { z } from "zod";
import { type JsonStore } from "../util/store.js";
import { UserFacingError } from "../errors.js";
import type { InstanceRef } from "../providers/whatsapp/types.js";

export interface NumberEntry {
  apelido: string;
  telefone?: string;
  instancia: string;
  token?: string;
}

const EntrySchema = z.object({
  apelido: z.string().min(1),
  telefone: z.string().optional(),
  instancia: z.string().min(1),
  token: z.string().optional(),
});

export function parseNumbersEnv(raw?: string): NumberEntry[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("WHATSAPP_NUMBERS precisa ser um JSON válido (lista de números).");
  }
  const r = z.array(EntrySchema).safeParse(data);
  if (!r.success) throw new Error("WHATSAPP_NUMBERS: cada item precisa de apelido e instancia.");
  return r.data.map((e) => ({ ...e, telefone: e.telefone?.replace(/\D/g, "") || undefined }));
}

/** Os números de WhatsApp deste dono (apelido -> instância). O primeiro é o padrão. */
export class NumberRegistry {
  constructor(
    private readonly store: JsonStore<{ numeros: NumberEntry[] }> | null,
    private readonly fixed: NumberEntry[],
    private readonly ownerPhone?: string,
  ) {}

  async list(): Promise<NumberEntry[]> {
    const extra = this.store ? (await this.store.read()).numeros : [];
    const all = [...this.fixed];
    for (const e of extra) if (!all.some((x) => x.apelido === e.apelido)) all.push(e);
    return all;
  }

  async get(apelido?: string): Promise<NumberEntry> {
    const all = await this.list();
    if (!all.length) {
      throw new UserFacingError(
        "Nenhum WhatsApp conectado ainda. Use conectar_whatsapp para conectar um número.",
        "sem_numero",
      );
    }
    if (!apelido) return all[0]!;
    const found = all.find((e) => e.apelido.toLowerCase() === apelido.toLowerCase() || e.instancia === apelido);
    if (!found) {
      throw new UserFacingError(
        `Não conheço o número "${apelido}". Números: ${all.map((e) => e.apelido).join(", ")}.`,
        "numero_desconhecido",
      );
    }
    return found;
  }

  async add(entry: NumberEntry): Promise<void> {
    if (!this.store)
      throw new UserFacingError("Neste modo os números são gerenciados pelo suporte.", "somente_leitura");
    await this.store.update((d) => {
      d.numeros = d.numeros.filter((e) => e.apelido !== entry.apelido);
      d.numeros.push(entry);
    });
  }

  /** O telefone do dono: o do número escolhido ou o OWNER_PHONE. */
  owner(entry?: NumberEntry): string | undefined {
    return entry?.telefone ?? this.ownerPhone;
  }
}

export function ref(e: NumberEntry): InstanceRef {
  return { name: e.instancia, token: e.token };
}
