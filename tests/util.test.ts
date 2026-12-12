import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { chunkText, htmlToText, normalize, stem, tokenize, truncate } from "../src/util/text.js";
import { formatDateTime, localParts, monthKey, parseDateTime } from "../src/util/time.js";
import { JsonStore, appendJsonLine } from "../src/util/store.js";
import { KeyedQueue } from "../src/util/async.js";
import { runBinary } from "../src/util/exec.js";
import { tmpDir } from "./fakes.js";

describe("texto", () => {
  it("normaliza, tokeniza e corta", () => {
    expect(normalize("  Olá,   MUNDO  ")).toBe("ola, mundo");
    expect(tokenize("Os preços das promoções")).toEqual(tokenize("preço promoção"));
    expect(tokenize("Entregamos")).toEqual(tokenize("entrega"));
    expect(stem("rapidamente")).toBe("rapid");
    expect(stem("cartoes")).toBe(stem("cartao"));
    expect(truncate("uma frase bem longa aqui", 12)).toBe("uma frase…");
    expect(truncate("curta", 10)).toBe("curta");
  });
  it("converte HTML em texto", () => {
    const t = htmlToText(
      "<html><head><title>x</title><style>a{}</style></head><body><p>Oi &amp; tchau</p><script>x()</script><p>Fim&#33;</p></body></html>",
    );
    expect(t).toContain("Oi & tchau");
    expect(t).toContain("Fim!");
    expect(t).not.toContain("x()");
  });
  it("quebra texto em trechos", () => {
    const text = Array.from({ length: 30 }, (_, i) => `Parágrafo ${i} com algum conteúdo. Mais uma frase aqui.`).join(
      "\n\n",
    );
    const chunks = chunkText(text, 300);
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.every((c) => c.length <= 300)).toBe(true);
    const giant = chunkText("palavra ".repeat(500), 200);
    expect(giant.every((c) => c.length <= 200)).toBe(true);
  });
});

describe("datas no fuso", () => {
  it("lê hora local de São Paulo e com fuso explícito", () => {
    expect(parseDateTime("2026-12-15T14:30", "America/Sao_Paulo").toISOString()).toBe("2026-12-15T17:30:00.000Z");
    expect(parseDateTime("2026-12-15 14:30", "America/Sao_Paulo").toISOString()).toBe("2026-12-15T17:30:00.000Z");
    expect(parseDateTime("2026-12-15", "America/Sao_Paulo").toISOString()).toBe("2026-12-15T03:00:00.000Z");
    expect(parseDateTime("2026-12-15T14:30:00Z", "America/Sao_Paulo").toISOString()).toBe("2026-12-15T14:30:00.000Z");
    expect(parseDateTime("2026-07-01T10:00", "Europe/Lisbon").toISOString()).toBe("2026-07-01T09:00:00.000Z");
    expect(() => parseDateTime("amanhã", "America/Sao_Paulo")).toThrow(/inválida/);
  });
  it("formata e decompõe", () => {
    const d = new Date("2026-12-15T17:30:00Z");
    expect(formatDateTime(d, "America/Sao_Paulo")).toContain("14:30");
    expect(localParts(d, "America/Sao_Paulo")).toMatchObject({ weekday: 2, hour: 14, minute: 30, ymd: "2026-12-15" });
    expect(monthKey(new Date("2027-01-01T01:00:00Z"), "America/Sao_Paulo")).toBe("2026-12");
  });
});

describe("armazenamento", () => {
  it("grava de forma atômica e serializa atualizações concorrentes", async () => {
    const dir = tmpDir();
    const s = new JsonStore<{ n: number }>(join(dir, "a", "x.json"), () => ({ n: 0 }));
    expect((await s.read()).n).toBe(0);
    await Promise.all(Array.from({ length: 25 }, () => s.update((d) => void (d.n += 1))));
    expect((await s.read()).n).toBe(25);
    await s.write({ n: 7 });
    expect((await s.read()).n).toBe(7);
    await appendJsonLine(join(dir, "log.jsonl"), { a: 1 });
    await appendJsonLine(join(dir, "log.jsonl"), { a: 2 });
    expect((await readFile(join(dir, "log.jsonl"), "utf8")).trim().split("\n")).toHaveLength(2);
  });
  it("fila por chave roda em ordem mesmo com erro", async () => {
    const q = new KeyedQueue();
    const order: number[] = [];
    const a = q.run("k", async () => {
      await new Promise((r) => setTimeout(r, 20));
      order.push(1);
    });
    const b = q.run("k", async () => {
      order.push(2);
      throw new Error("x");
    });
    const c = q.run("k", async () => void order.push(3));
    await a;
    await expect(b).rejects.toThrow("x");
    await c;
    expect(order).toEqual([1, 2, 3]);
  });
  it("runBinary avisa quando o programa não existe", async () => {
    await expect(runBinary("programa-que-nao-existe-xyz", [])).rejects.toThrow(/não está instalado/);
    expect((await runBinary("cat", [], Buffer.from("eco"))).toString()).toBe("eco");
    await expect(runBinary("sh", ["-c", "exit 3"])).rejects.toThrow(/código 3/);
  });
});
