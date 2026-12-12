import { join } from "node:path";
import { appendJsonLine } from "../util/store.js";
import { sha256Hex } from "../util/ids.js";

/**
 * Trilha de auditoria em JSONL: quem, quando, o quê e para quem.
 * O texto da mensagem não entra: só o tamanho e um hash, para conferência.
 */
export interface AuditEntry {
  acao: string;
  rascunho?: string;
  destino?: string;
  tipo?: string;
  status?: string;
  detalhe?: string;
  texto?: string;
}

export class AuditLog {
  constructor(
    private readonly dataDir: string,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  get file(): string {
    return join(this.dataDir, "auditoria.jsonl");
  }

  async write(e: AuditEntry): Promise<void> {
    const { texto, ...rest } = e;
    const entry: Record<string, unknown> = { em: this.clock().toISOString(), ...rest };
    if (texto !== undefined) {
      entry.tamanho = texto.length;
      entry.hash = sha256Hex(texto).slice(0, 16);
    }
    await appendJsonLine(this.file, entry);
  }
}
