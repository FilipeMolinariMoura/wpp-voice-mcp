import { ProviderError } from "./errors.js";

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  headers?: Record<string, string>;
  json?: unknown;
  body?: RequestInit["body"];
  timeoutMs?: number;
  retries?: number;
}

/**
 * fetch com timeout, repetição exponencial para falhas transitórias
 * (rede, 429 e 5xx) e erro com contexto. Não repete POST que já chegou ao
 * servidor com resposta 4xx, para não duplicar envio.
 */
export async function request(provider: string, url: string, opts: RequestOptions = {}): Promise<Response> {
  const { method = "GET", headers = {}, json, body, timeoutMs = 30_000, retries = 2 } = opts;
  let attempt = 0;
  for (;;) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method,
        headers: json !== undefined ? { "content-type": "application/json", ...headers } : headers,
        body: json !== undefined ? JSON.stringify(json) : body,
        signal: ctrl.signal,
      });
      if (res.ok) return res;
      const transient = res.status === 429 || res.status >= 500;
      if (transient && attempt < retries) {
        await sleep(backoff(attempt++, res.headers.get("retry-after")));
        continue;
      }
      const text = (await res.text()).slice(0, 400);
      throw new ProviderError(provider, res.status, text || res.statusText);
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      if (attempt < retries) {
        await sleep(backoff(attempt++, null));
        continue;
      }
      const reason = (err as Error).name === "AbortError" ? "tempo esgotado" : (err as Error).message;
      throw new ProviderError(provider, 0, reason);
    } finally {
      clearTimeout(timer);
    }
  }
}

export async function requestJson<T>(provider: string, url: string, opts?: RequestOptions): Promise<T> {
  const res = await request(provider, url, opts);
  const text = await res.text();
  return (text ? JSON.parse(text) : {}) as T;
}

function backoff(attempt: number, retryAfter: string | null): number {
  const ra = retryAfter ? Number(retryAfter) * 1000 : NaN;
  if (Number.isFinite(ra) && ra > 0) return Math.min(ra, 10_000);
  return Math.min(500 * 2 ** attempt + Math.random() * 250, 8_000);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
