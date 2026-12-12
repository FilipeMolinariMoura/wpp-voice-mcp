import { tokenize } from "../util/text.js";

export interface Doc<T> {
  id: string;
  text: string;
  meta: T;
}

export interface Hit<T> {
  id: string;
  score: number;
  text: string;
  meta: T;
}

/** Busca BM25 local, sem serviço externo nem embeddings. Bom o bastante para uma base pequena. */
export function bm25Search<T>(docs: Doc<T>[], query: string, limit = 5, k1 = 1.4, b = 0.75): Hit<T>[] {
  const q = [...new Set(tokenize(query))];
  if (!q.length || !docs.length) return [];
  const tokenized = docs.map((d) => tokenize(d.text));
  const avgdl = tokenized.reduce((a, t) => a + t.length, 0) / docs.length || 1;
  const df = new Map<string, number>();
  for (const toks of tokenized) for (const t of new Set(toks)) df.set(t, (df.get(t) ?? 0) + 1);
  const N = docs.length;
  const hits: Hit<T>[] = [];
  docs.forEach((d, i) => {
    const toks = tokenized[i]!;
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
    let score = 0;
    for (const term of q) {
      const f = tf.get(term);
      if (!f) continue;
      const n = df.get(term) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * toks.length) / avgdl));
    }
    if (score > 0) hits.push({ id: d.id, score: Math.round(score * 1000) / 1000, text: d.text, meta: d.meta });
  });
  return hits.sort((a, b2) => b2.score - a.score).slice(0, limit);
}
