#!/usr/bin/env node
/**
 * Servidor do site para hospedagem própria (contêiner atrás de um proxy com TLS, como o Caddy).
 * Serve os arquivos estáticos e as duas funções de api/, com os mesmos cabeçalhos do vercel.json.
 *
 *   node servidor.mjs
 *
 * Variáveis: as mesmas do .env.example, mais
 *   PORT            porta (padrão 3000)
 *   ESTADO_ARQUIVO  arquivo JSON de estado num volume (por exemplo /data/estado.json)
 *   NOINDEX         "true" manda X-Robots-Tag: noindex (use enquanto estiver em sandbox)
 *
 * O proxy da frente precisa reescrever X-Forwarded-For com o IP real (o Caddy faz isso por padrão).
 */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { tratarAssinar } from "./api/assinar.js";
import { tratarWebhook } from "./api/asaas-webhook.js";
import { tratarPagamento } from "./api/pagamento.js";
import { tratarCancelamento } from "./api/cancelar-assinatura.js";

const RAIZ = resolve(fileURLToPath(new URL(".", import.meta.url)));
/** Build do app React (a home). Se não existir, o site cai na index.html estática da raiz. */
const RAIZ_APP = join(RAIZ, "app", "dist");

export const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".sh": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".gz": "application/gzip",
  ".zip": "application/zip",
};

/** Caminhos que nunca são servidos, mesmo existindo no disco. */
export const BLOQUEADOS = [
  /^\/\./,
  /^\/api\//,
  /^\/tests\//,
  /^\/scripts\//,
  /^\/node_modules\//,
  /^\/data\//,
  /^\/app\//,
  /^\/(README\.md|package\.json|vercel\.json|servidor\.mjs|Dockerfile)$/,
];

/** Endereços curtos: /instalar abre instalar.html, e assim por diante. */
const ATALHOS = { "/assinar": "/assinar.html", "/sobre": "/sobre.html", "/conectar": "/instalar.html", "/instalar": "/instalar.html", "/conector": "/conector.html", "/painel": "/painel.html", "/entrar": "/painel.html", "/docs": "/conector.html", "/inbox": "/inbox.html", "/termos": "/termos.html", "/privacidade": "/privacidade.html", "/obrigado": "/obrigado.html" };

function lerCabecalhos(raiz) {
  const vercel = JSON.parse(readFileSync(join(raiz, "vercel.json"), "utf8"));
  const globais = Object.fromEntries((vercel.headers.find((h) => h.source === "/(.*)")?.headers || []).map((h) => [h.key, h.value]));
  const cache = (caminho) => {
    if (caminho.startsWith("/_app/")) return "public, max-age=31536000, immutable";
    if (/^\/(assets|fonts|sections|brand|icons)\//.test(caminho)) return "public, max-age=604800, stale-while-revalidate=86400";
    if (/^\/(css|js)\//.test(caminho)) return "public, max-age=3600, must-revalidate";
    if (caminho === "/config.js") return "public, max-age=300, must-revalidate";
    return "no-cache";
  };
  return { globais, cache };
}

export function criarServidor({ raiz = RAIZ, raizApp = RAIZ_APP, env = process.env, assinar = tratarAssinar, webhook = tratarWebhook, pagamento = tratarPagamento, cancelar = tratarCancelamento } = {}) {
  const { globais, cache } = lerCabecalhos(raiz);
  if (env.NOINDEX === "true") globais["X-Robots-Tag"] = "noindex, nofollow";
  const site = (env.SITE_URL || "http://localhost").replace(/\/+$/, "");

  async function paraRequest(req) {
    const partes = [];
    let total = 0;
    for await (const p of req) {
      total += p.length;
      if (total > 512 * 1024) throw Object.assign(new Error("corpo grande"), { status: 413 });
      partes.push(p);
    }
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string" && k !== "x-real-ip") headers.set(k, v);
    const fwd = req.headers["x-forwarded-for"];
    const ip = (typeof fwd === "string" && fwd.split(",")[0].trim()) || req.socket.remoteAddress || "desconhecido";
    headers.set("x-real-ip", ip);
    const corpo = ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(partes);
    return new Request(`${site}${req.url}`, { method: req.method, headers, body: corpo });
  }

  async function responder(res, resposta) {
    res.writeHead(resposta.status, Object.fromEntries(resposta.headers.entries()));
    res.end(Buffer.from(await resposta.arrayBuffer()));
  }

  async function servirArquivo(req, res, absoluto, caminho, status = 200) {
    const conteudo = await readFile(absoluto);
    res.writeHead(status, {
      ...globais,
      "Content-Type": TIPOS[extname(absoluto)] || "application/octet-stream",
      "Content-Length": conteudo.length,
      "Cache-Control": status === 200 ? cache(caminho) : "no-store",
    });
    res.end(req.method === "HEAD" ? undefined : conteudo);
  }

  const nao = (req, res) => servirArquivo(req, res, join(raiz, "404.html"), "/404.html", 404);

  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://local");
      if (url.pathname === "/healthz") {
        res.writeHead(200, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
        return res.end("ok");
      }
      if (url.pathname === "/api/assinar") return responder(res, await assinar(await paraRequest(req)));
      if (url.pathname === "/api/asaas-webhook") return responder(res, await webhook(await paraRequest(req)));
      if (url.pathname === "/api/pagamento") return responder(res, await pagamento(await paraRequest(req)));
      if (url.pathname === "/api/cancelar-assinatura") return responder(res, await cancelar(await paraRequest(req)));
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405, { Allow: "GET, HEAD" });
        return res.end();
      }

      let caminho;
      try {
        caminho = decodeURIComponent(url.pathname);
      } catch {
        return nao(req, res);
      }
      caminho = ATALHOS[caminho.replace(/\/+$/, "")] || caminho;
      if (BLOQUEADOS.some((r) => r.test(caminho))) return nao(req, res);
      if (caminho.endsWith("/")) caminho += "index.html";
      // Primeiro o build do app (home e seus arquivos), depois os arquivos estáticos da raiz.
      for (const base of [raizApp, raiz]) {
        const absoluto = normalize(join(base, caminho));
        if (!absoluto.startsWith(base + sep)) return nao(req, res);
        const info = await stat(absoluto).catch(() => null);
        if (info?.isFile()) return servirArquivo(req, res, absoluto, caminho);
      }
      return nao(req, res);
    } catch (err) {
      if (err?.status === 413) {
        res.writeHead(413);
        return res.end();
      }
      console.error(err);
      if (!res.headersSent) res.writeHead(500);
      res.end("erro");
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const porta = Number(process.env.PORT || 3000);
  const servidor = criarServidor();
  servidor.listen(porta, "0.0.0.0", () => console.log(`site no ar na porta ${porta}`));
  const parar = () => servidor.close(() => process.exit(0));
  process.on("SIGTERM", parar);
  process.on("SIGINT", parar);
}
