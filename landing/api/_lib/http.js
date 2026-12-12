/** Utilitários HTTP das funções (Request e Response padrão da Web). */

const CABECALHOS_BASE = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export function json(corpo, status = 200, extras = {}) {
  return new Response(JSON.stringify(corpo), { status, headers: { ...CABECALHOS_BASE, ...extras } });
}

/**
 * Origens que podem chamar /api/assinar pelo navegador: só a do SITE_URL. Fora de produção,
 * localhost e 127.0.0.1 também passam, para testar com `npm run dev` ou `vercel dev`.
 */
export function origemPermitida(origem, config) {
  if (!origem) return false;
  if (config.origemSite && origem === config.origemSite) return true;
  if (config.ambiente !== "production") {
    try {
      const u = new URL(origem);
      return (u.hostname === "localhost" || u.hostname === "127.0.0.1") && (u.protocol === "http:" || u.protocol === "https:");
    } catch {
      return false;
    }
  }
  return false;
}

export function cabecalhosCors(origem, config) {
  const base = { Vary: "Origin" };
  if (!origemPermitida(origem, config)) return base;
  return {
    ...base,
    "Access-Control-Allow-Origin": origem,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "600",
  };
}

/** IP de quem chamou. Na Vercel, x-real-ip e x-forwarded-for são escritos pela própria plataforma. */
export function ipDe(request) {
  const real = request.headers.get("x-real-ip");
  if (real) return real.trim();
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return "desconhecido";
}

/** Lê o corpo como JSON com limite de tamanho. Lança { status, mensagem } em caso de problema. */
export async function lerJson(request, limiteBytes = 16 * 1024) {
  const tipo = request.headers.get("content-type") || "";
  if (!tipo.toLowerCase().includes("application/json")) {
    throw { status: 415, mensagem: "Envie os dados como JSON." };
  }
  const declarado = Number(request.headers.get("content-length") || 0);
  if (declarado > limiteBytes) throw { status: 413, mensagem: "Corpo grande demais." };
  const texto = await request.text();
  if (Buffer.byteLength(texto) > limiteBytes) throw { status: 413, mensagem: "Corpo grande demais." };
  try {
    return JSON.parse(texto);
  } catch {
    throw { status: 400, mensagem: "JSON inválido." };
  }
}
