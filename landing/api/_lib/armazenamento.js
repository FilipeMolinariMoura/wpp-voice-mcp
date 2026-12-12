/**
 * Onde as funções guardam o pouco que precisam lembrar: eventos já processados (idempotência),
 * contador do limite por IP, assinaturas criadas e o estado de cada conta.
 *
 * Sem configuração, fica na memória da instância. Serve para testar, mas na Vercel cada instância
 * tem a sua memória e ela some quando a instância dorme. Para produção, ligue um Redis pela API
 * REST da Upstash (grátis no plano inicial; na Vercel é a integração "Upstash for Redis", que já
 * cria UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN, ou KV_REST_API_URL e KV_REST_API_TOKEN).
 *
 * Interface comum: get, set, setNX, del, incr. Valores são JSON.
 *
 * Num servidor próprio com uma instância só, use ESTADO_ARQUIVO (arquivo JSON num volume).
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";

const LIMITE_ENTRADAS_MEMORIA = 20000;

export function criarArmazenamentoMemoria(agora = () => Date.now()) {
  const mapa = new Map();
  const vivo = (k) => {
    const e = mapa.get(k);
    if (!e) return undefined;
    if (e.expira && e.expira <= agora()) {
      mapa.delete(k);
      return undefined;
    }
    return e;
  };
  const gravar = (k, valor, ttlSeg) => {
    if (mapa.size >= LIMITE_ENTRADAS_MEMORIA) {
      // Limpa os vencidos; se ainda estiver cheio, descarta os mais antigos.
      for (const chave of mapa.keys()) vivo(chave);
      while (mapa.size >= LIMITE_ENTRADAS_MEMORIA) mapa.delete(mapa.keys().next().value);
    }
    mapa.set(k, { valor, expira: ttlSeg ? agora() + ttlSeg * 1000 : 0 });
  };
  return {
    tipo: "memoria",
    async get(k) {
      return vivo(k)?.valor ?? null;
    },
    async set(k, valor, ttlSeg) {
      gravar(k, valor, ttlSeg);
    },
    async setNX(k, valor, ttlSeg) {
      if (vivo(k)) return false;
      gravar(k, valor, ttlSeg);
      return true;
    },
    async del(k) {
      mapa.delete(k);
    },
    async incr(k, ttlSeg) {
      const e = vivo(k);
      const n = (typeof e?.valor === "number" ? e.valor : 0) + 1;
      if (e) e.valor = n;
      else gravar(k, n, ttlSeg);
      return n;
    },
  };
}

export function criarArmazenamentoRedis({ url, token, fetchImpl = fetch }) {
  const comando = async (args) => {
    const r = await fetchImpl(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(3000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(`Redis: ${j.error || r.status}`);
    return j.result;
  };
  const pipeline = async (lista) => {
    const r = await fetchImpl(`${url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(lista),
      signal: AbortSignal.timeout(3000),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok || !Array.isArray(j)) throw new Error(`Redis pipeline: ${r.status}`);
    return j.map((x) => x.result);
  };
  const ex = (ttlSeg) => (ttlSeg ? ["EX", String(Math.ceil(ttlSeg))] : []);
  return {
    tipo: "redis",
    async get(k) {
      const v = await comando(["GET", k]);
      if (v === null || v === undefined) return null;
      try {
        return JSON.parse(v);
      } catch {
        return v;
      }
    },
    async set(k, valor, ttlSeg) {
      await comando(["SET", k, JSON.stringify(valor), ...ex(ttlSeg)]);
    },
    async setNX(k, valor, ttlSeg) {
      return (await comando(["SET", k, JSON.stringify(valor), "NX", ...ex(ttlSeg)])) === "OK";
    },
    async del(k) {
      await comando(["DEL", k]);
    },
    async incr(k, ttlSeg) {
      const [n] = await pipeline([["INCR", k], ["EXPIRE", k, String(Math.ceil(ttlSeg || 60)), "NX"]]);
      return Number(n);
    },
  };
}

/**
 * Arquivo JSON local, para quando o site roda num servidor próprio com uma instância só (por
 * exemplo, um contêiner na VPS com o arquivo num volume). Mantém tudo na memória e regrava o
 * arquivo inteiro, de forma atômica (arquivo temporário + rename), a cada mudança: o webhook só
 * responde 200 depois que a idempotência já está no disco.
 */
export function criarArmazenamentoArquivo(caminho, agora = () => Date.now()) {
  const mapa = new Map();
  if (existsSync(caminho)) {
    try {
      const salvo = JSON.parse(readFileSync(caminho, "utf8"));
      for (const [k, e] of Object.entries(salvo)) {
        if (!e.expira || e.expira > agora()) mapa.set(k, e);
      }
    } catch (err) {
      throw new Error(`Não consegui ler ${caminho}: ${err.message}`);
    }
  }
  const salvar = () => {
    const tmp = `${caminho}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(Object.fromEntries(mapa)), { mode: 0o600 });
    renameSync(tmp, caminho);
  };
  const vivo = (k) => {
    const e = mapa.get(k);
    if (!e) return undefined;
    if (e.expira && e.expira <= agora()) {
      mapa.delete(k);
      return undefined;
    }
    return e;
  };
  const gravar = (k, valor, ttlSeg) => {
    if (mapa.size >= LIMITE_ENTRADAS_MEMORIA) {
      for (const chave of mapa.keys()) vivo(chave);
      while (mapa.size >= LIMITE_ENTRADAS_MEMORIA) mapa.delete(mapa.keys().next().value);
    }
    mapa.set(k, { valor, expira: ttlSeg ? agora() + ttlSeg * 1000 : 0 });
    salvar();
  };
  return {
    tipo: "arquivo",
    async get(k) {
      return vivo(k)?.valor ?? null;
    },
    async set(k, valor, ttlSeg) {
      gravar(k, valor, ttlSeg);
    },
    async setNX(k, valor, ttlSeg) {
      if (vivo(k)) return false;
      gravar(k, valor, ttlSeg);
      return true;
    },
    async del(k) {
      if (mapa.delete(k)) salvar();
    },
    async incr(k, ttlSeg) {
      const e = vivo(k);
      const n = (typeof e?.valor === "number" ? e.valor : 0) + 1;
      if (e) {
        e.valor = n;
        salvar();
      } else gravar(k, n, ttlSeg);
      return n;
    },
  };
}

// Uma instância por processo: a memória sobrevive entre chamadas na mesma instância.
let compartilhado = null;

export function obterArmazenamento(config) {
  if (compartilhado) return compartilhado;
  compartilhado =
    config.redisUrl && config.redisToken
      ? criarArmazenamentoRedis({ url: config.redisUrl, token: config.redisToken })
      : config.arquivoEstado
        ? criarArmazenamentoArquivo(config.arquivoEstado)
        : criarArmazenamentoMemoria();
  if (compartilhado.tipo === "memoria") {
    console.warn("[armazenamento] sem Redis configurado: idempotência e limite valem só por instância.");
  }
  return compartilhado;
}
