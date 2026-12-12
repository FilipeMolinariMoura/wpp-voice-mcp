#!/usr/bin/env node
/**
 * Servidor local para ver o site e testar o checkout sem instalar nada.
 *
 *   node scripts/dev.mjs           site + funções /api, usando o .env (Asaas sandbox de verdade)
 *   node scripts/dev.mjs --mock    site + funções /api com um Asaas de mentira, sem rede
 *
 * Porta: PORT (padrão 3000). Aplica os mesmos cabeçalhos do vercel.json (inclusive a CSP), para
 * você ver localmente qualquer coisa que a CSP bloquearia em produção.
 */
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";

const RAIZ = resolve(fileURLToPath(new URL("..", import.meta.url)));
const MOCK = process.argv.includes("--mock");
const PORTA = Number(process.env.PORT || 3000);

// .env simples (KEY=VALUE), sem sobrescrever o que já veio do ambiente.
const arquivoEnv = join(RAIZ, ".env");
if (existsSync(arquivoEnv)) {
  for (const linha of readFileSync(arquivoEnv, "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || linha.trim().startsWith("#")) continue;
    const valor = m[2].replace(/^(['"])(.*)\1$/, "$2");
    if (process.env[m[1]] === undefined && valor !== "") process.env[m[1]] = valor;
  }
}

const SITE = `http://localhost:${PORTA}`;
process.env.SITE_URL ||= SITE;

if (MOCK) {
  const porta = await iniciarAsaasDeMentira();
  process.env.ASAAS_BASE_URL = `http://127.0.0.1:${porta}/v3`;
  process.env.ASAAS_API_KEY = "mock_local_sem_valor_real";
  process.env.ASAAS_ENV = "sandbox";
  process.env.ASAAS_WEBHOOK_TOKEN ||= "token-local-de-teste-com-mais-de-32-caracteres";
  console.log(`Asaas de mentira em http://127.0.0.1:${porta}/v3`);
}

const { tratarAssinar } = await import("../api/assinar.js");
const { tratarWebhook } = await import("../api/asaas-webhook.js");

const vercel = JSON.parse(readFileSync(join(RAIZ, "vercel.json"), "utf8"));
const cabecalhosGlobais = Object.fromEntries(
  (vercel.headers.find((h) => h.source === "/(.*)")?.headers || [])
    .filter((h) => h.key !== "Strict-Transport-Security")
    .map((h) => [h.key, h.value]),
);

const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
};
const BLOQUEADOS = [/^\/\./, /^\/api\//, /^\/tests\//, /^\/scripts\//, /^\/node_modules\//, /^\/(README\.md|package\.json|vercel\.json)$/];

async function paraRequest(req) {
  const partes = [];
  for await (const p of req) partes.push(p);
  const corpo = Buffer.concat(partes);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  headers.set("x-real-ip", req.socket.remoteAddress || "127.0.0.1");
  return new Request(`${SITE}${req.url}`, { method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : corpo });
}

async function responder(res, resposta) {
  const h = Object.fromEntries(resposta.headers.entries());
  res.writeHead(resposta.status, h);
  res.end(Buffer.from(await resposta.arrayBuffer()));
}

async function servirArquivo(res, caminho, status = 200) {
  const conteudo = await readFile(caminho);
  res.writeHead(status, { ...cabecalhosGlobais, "Content-Type": TIPOS[extname(caminho)] || "application/octet-stream", "Cache-Control": "no-store" });
  res.end(conteudo);
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, SITE);
    if (url.pathname === "/api/assinar") return responder(res, await tratarAssinar(await paraRequest(req)));
    if (url.pathname === "/api/asaas-webhook") return responder(res, await tratarWebhook(await paraRequest(req)));

    let caminho = decodeURIComponent(url.pathname);
    if (BLOQUEADOS.some((r) => r.test(caminho))) return servirArquivo(res, join(RAIZ, "404.html"), 404);
    if (caminho.endsWith("/")) caminho += "index.html";
    const absoluto = normalize(join(RAIZ, caminho));
    if (!absoluto.startsWith(RAIZ + sep)) return servirArquivo(res, join(RAIZ, "404.html"), 404);
    const info = await stat(absoluto).catch(() => null);
    if (!info?.isFile()) return servirArquivo(res, join(RAIZ, "404.html"), 404);
    return servirArquivo(res, absoluto);
  } catch (err) {
    console.error(err);
    res.writeHead(500).end("erro");
  }
}).listen(PORTA, () => {
  console.log(`Site em ${SITE}${MOCK ? " (checkout com Asaas de mentira)" : ""}`);
});

/** Um Asaas mínimo, em memória, só com as rotas que o checkout usa. */
function iniciarAsaasDeMentira() {
  const clientes = [];
  const assinaturas = [];
  const cobrancas = [];
  const json = (res, status, corpo) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(corpo));
  };
  const servidor = createServer(async (req, res) => {
    if (!req.headers.access_token) return json(res, 401, { errors: [{ code: "invalid_access_token", description: "sem chave" }] });
    const partes = [];
    for await (const p of req) partes.push(p);
    const corpo = partes.length ? JSON.parse(Buffer.concat(partes).toString()) : null;
    const url = new URL(req.url, "http://x");
    const p = url.pathname.replace(/^\/v3/, "");
    let m;
    if (req.method === "GET" && p === "/customers") {
      const data = clientes.filter((c) => c.cpfCnpj === url.searchParams.get("cpfCnpj"));
      return json(res, 200, { object: "list", hasMore: false, totalCount: data.length, limit: 20, offset: 0, data });
    }
    if (req.method === "POST" && p === "/customers") {
      const c = { object: "customer", id: `cus_${randomUUID().slice(0, 12)}`, deleted: false, ...corpo };
      clientes.push(c);
      return json(res, 200, c);
    }
    if (req.method === "GET" && (m = p.match(/^\/customers\/([^/]+)$/))) {
      const c = clientes.find((x) => x.id === m[1]);
      return c ? json(res, 200, c) : json(res, 404, { errors: [{ description: "não encontrado" }] });
    }
    if (req.method === "GET" && p === "/subscriptions") {
      const data = assinaturas.filter((s) => s.customer === url.searchParams.get("customer"));
      return json(res, 200, { object: "list", hasMore: false, totalCount: data.length, data });
    }
    if (req.method === "POST" && p === "/subscriptions") {
      const s = { object: "subscription", id: `sub_${randomUUID().slice(0, 12)}`, status: "ACTIVE", deleted: false, ...corpo };
      assinaturas.push(s);
      cobrancas.push({
        object: "payment",
        id: `pay_${randomUUID().slice(0, 12)}`,
        subscription: s.id,
        customer: s.customer,
        value: s.value,
        status: "PENDING",
        dueDate: s.nextDueDate,
        deleted: false,
        invoiceUrl: `${SITE}/obrigado.html?mock=fatura`,
        description: s.description,
        externalReference: s.externalReference,
      });
      return json(res, 200, s);
    }
    if (req.method === "GET" && (m = p.match(/^\/subscriptions\/([^/]+)\/payments$/))) {
      const data = cobrancas.filter((c) => c.subscription === m[1]);
      return json(res, 200, { object: "list", hasMore: false, totalCount: data.length, data });
    }
    return json(res, 404, { errors: [{ description: "rota não existe no mock" }] });
  });
  return new Promise((ok) => servidor.listen(0, "127.0.0.1", () => ok(servidor.address().port)));
}
