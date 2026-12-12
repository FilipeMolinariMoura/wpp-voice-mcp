import { mkdir, readFile, rename, writeFile, appendFile } from "node:fs/promises";
import { dirname } from "node:path";
import { randomBytes } from "node:crypto";

/**
 * Armazenamento em JSON com escrita atômica (arquivo temporário + rename) e
 * fila por arquivo: duas atualizações simultâneas nunca se atropelam dentro
 * do mesmo processo. Feito para dados pequenos (rascunhos, agenda, notas).
 */
const locks = new Map<string, Promise<unknown>>();

function withLock<R>(key: string, fn: () => Promise<R>): Promise<R> {
  const prev = locks.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  const tail = next.catch(() => undefined);
  locks.set(key, tail);
  void tail.then(() => {
    if (locks.get(key) === tail) locks.delete(key);
  });
  return next;
}

export class JsonStore<T> {
  constructor(
    readonly file: string,
    private readonly defaults: () => T,
  ) {}

  async read(): Promise<T> {
    try {
      const text = await readFile(this.file, "utf8");
      return { ...(this.defaults() as object), ...(JSON.parse(text) as object) } as T;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return this.defaults();
      throw err;
    }
  }

  /** Lê, aplica a mudança e grava, tudo sob a trava do arquivo. Devolve o que a função devolver. */
  async update<R>(fn: (data: T) => R | Promise<R>): Promise<R> {
    return withLock(this.file, async () => {
      const data = await this.read();
      const result = await fn(data);
      await writeAtomic(this.file, JSON.stringify(data, null, 2));
      return result;
    });
  }

  async write(data: T): Promise<void> {
    await withLock(this.file, () => writeAtomic(this.file, JSON.stringify(data, null, 2)));
  }
}

export async function writeAtomic(file: string, content: string | Buffer): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(tmp, content, { mode: 0o600 });
  await rename(tmp, file);
}

/** Linha a linha (JSON Lines): bom para trilha de auditoria, que só cresce. */
export async function appendJsonLine(file: string, entry: unknown): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await withLock(file, () => appendFile(file, JSON.stringify(entry) + "\n", { mode: 0o600 }));
}
