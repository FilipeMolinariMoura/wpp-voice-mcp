import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { timingSafeEqual, createHash } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Runtime } from "../runtime.js";
import type { AppContext } from "../context.js";
import { buildServer, VERSION } from "../server.js";
import { STATE_MESSAGE } from "../hosted/tenants.js";
import { ProvisioningEvent, verifySignature } from "../hosted/provisioning.js";
import { inc, render } from "./metrics.js";
import { log } from "../logger.js";
import type { Edition, ToolOptions } from "../tools/index.js";
import { createOAuth, OAuthStore, resourceMetadataUrl } from "./oauth.js";
import { createPanel } from "../hosted/panel.js";

export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb) && a.length === b.length;
}

class BodyTooLarge extends Error {}

function readBody(req: IncomingMessage, max: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers["content-length"] ?? 0);
    if (declared > max) return reject(new BodyTooLarge());
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > max) {
        reject(new BodyTooLarge());
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function send(res: ServerResponse, status: number, body: unknown, type = "application/json; charset=utf-8"): void {
  if (res.headersSent) return;
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}

function jsonRpcError(res: ServerResponse, status: number, message: string): void {
  send(res, status, { jsonrpc: "2.0", error: { code: -32001, message }, id: null });
}

function bearer(req: IncomingMessage): string | undefined {
  const h = req.headers.authorization;
  return h?.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() : undefined;
}

export interface HttpOptions {
  toolOptions?: ToolOptions;
  /** Para testes: fetch usado com o Google no "Entrar com Google". */
  googleFetch?: typeof fetch;
}

export function createHttpServer(rt: Runtime, opts: HttpOptions = {}): http.Server {
  const c = rt.config;
  const oauthStore = new OAuthStore(c.DATA_DIR);
  const oauth = createOAuth({ rt, store: oauthStore, send, readBody, safeEqual });
  const panel =
    rt.sessions && rt.provisioning
      ? createPanel({ rt, sessions: rt.sessions, send, readBody, oauth: oauthStore, googleFetch: opts.googleFetch })
      : undefined;

  async function resolveMcpContext(
    req: IncomingMessage,
    pathToken?: string,
  ): Promise<AppContext | { status: number; message: string }> {
    const token = pathToken ?? bearer(req);
    if (!token) return { status: 401, message: "Falta o token do conector." };
    if (!pathToken) {
      const viaOAuth = await oauth.resolveAccess(token);
      if (viaOAuth) return viaOAuth;
    }
    if (c.MODE === "local") {
      return c.MCP_AUTH_TOKEN && safeEqual(token, c.MCP_AUTH_TOKEN)
        ? rt.localContext()
        : { status: 401, message: "Token inválido." };
    }
    const t = await rt.tenants!.findByToken(token);
    if (!t) return { status: 401, message: "Token inválido. Confira a URL do seu conector." };
    if (t.estado !== "ativo") return { status: 403, message: STATE_MESSAGE[t.estado] };
    return rt.tenantContext(t);
  }

  async function handleMcp(
    req: IncomingMessage,
    res: ServerResponse,
    pathToken?: string,
    edition: Edition = "completa",
  ): Promise<void> {
    const metadata = resourceMetadataUrl(oauth.base(req), edition === "essencial" ? "/essencial/mcp" : "");
    if (req.method !== "POST") {
      if (!pathToken && !bearer(req)) {
        res.setHeader("www-authenticate", `Bearer resource_metadata="${metadata}"`);
        return jsonRpcError(res, 401, "Falta o token do conector.");
      }
      res.setHeader("allow", "POST");
      return jsonRpcError(res, 405, "Use POST (servidor sem sessão).");
    }
    const ctx = await resolveMcpContext(req, pathToken);
    if ("status" in ctx) {
      // Sem link pessoal: avisa o assistente onde fica o login OAuth (RFC 9728).
      if (ctx.status === 401 && !pathToken) res.setHeader("www-authenticate", `Bearer resource_metadata="${metadata}"`);
      return jsonRpcError(res, ctx.status, ctx.message);
    }
    const raw = await readBody(req, c.MAX_BODY_BYTES);
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return jsonRpcError(res, 400, "JSON inválido.");
    }
    inc("wvm_mcp_requests_total");
    const server = buildServer(ctx, opts.toolOptions, edition);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req as IncomingMessage & { auth?: never }, res, body);
  }

  async function handleWebhook(req: IncomingMessage, res: ServerResponse, secret: string): Promise<void> {
    if (req.method !== "POST") return send(res, 405, { ok: false });
    let ctx: AppContext | undefined;
    let expectInstance: string | undefined;
    if (c.MODE === "local") {
      if (c.WEBHOOK_SECRET && safeEqual(secret, c.WEBHOOK_SECRET)) ctx = rt.localContext();
    } else {
      const dot = secret.indexOf(".");
      const t =
        dot > 0 ? await rt.tenants!.findByWebhookSecret(secret.slice(0, dot), secret.slice(dot + 1)) : undefined;
      if (t && t.estado === "ativo") {
        ctx = rt.tenantContext(t);
        expectInstance = t.instancia;
      } else if (t) return send(res, 200, { ok: true, ignorado: "cliente inativo" });
    }
    if (!ctx) return send(res, 404, { ok: false });
    const raw = await readBody(req, c.MAX_BODY_BYTES);
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return send(res, 400, { ok: false });
    }
    const incoming = ctx.providers.wa
      .parseWebhook(body)
      .filter((m) => !expectInstance || !m.instance || m.instance === expectInstance);
    send(res, 200, { ok: true, recebidas: incoming.length });
    for (const m of incoming) {
      try {
        const out = await ctx.attendant.handle(ctx, m);
        inc("wvm_webhook_messages_total", { resultado: out.tipo });
      } catch (err) {
        inc("wvm_webhook_messages_total", { resultado: "erro" });
        log.warn("atendente falhou", { tenant: ctx.tenantId, erro: (err as Error).message });
      }
    }
  }

  async function handleProvisioning(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method !== "POST") return send(res, 405, { ok: false });
    if (!rt.provisioning || !c.PROVISIONING_SECRET)
      return send(res, 404, { ok: false, erro: "provisionamento desligado" });
    const raw = await readBody(req, 256_000);
    const sig = req.headers["x-wvm-signature"];
    if (!verifySignature(raw, typeof sig === "string" ? sig : undefined, c.PROVISIONING_SECRET)) {
      return send(res, 401, { ok: false, erro: "assinatura inválida" });
    }
    let evt: ProvisioningEvent;
    try {
      evt = ProvisioningEvent.parse(JSON.parse(raw));
    } catch {
      return send(res, 400, { ok: false, erro: "evento inválido" });
    }
    inc("wvm_provisioning_events_total", { acao: evt.acao });
    const r = await rt.provisioning.handleEvent(evt);
    send(res, 200, r);
  }

  async function handleIcs(res: ServerResponse, key: string): Promise<void> {
    const dot = key.indexOf(".");
    if (dot <= 0) return send(res, 404, "não encontrado", "text/plain; charset=utf-8");
    const tenantId = key.slice(0, dot);
    const secret = key.slice(dot + 1);
    let ctx: AppContext | undefined;
    if (c.MODE === "local" && tenantId === "local") ctx = rt.localContext();
    else if (c.MODE === "hosted" && /^[a-z0-9-]+$/.test(tenantId)) {
      const t = (await rt.tenants!.list()).find((x) => x.id === tenantId && x.estado === "ativo");
      if (t) ctx = rt.tenantContext(t);
    }
    if (!ctx) return send(res, 404, "não encontrado", "text/plain; charset=utf-8");
    const expected = (await ctx.agenda.peekIcsSecret()) ?? "";
    if (!expected || !safeEqual(secret, expected)) return send(res, 404, "não encontrado", "text/plain; charset=utf-8");
    send(res, 200, await ctx.agenda.ics(`Agenda · ${ctx.tenantName ?? c.OWNER_NAME}`), "text/calendar; charset=utf-8");
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const origin = req.headers.origin;
    // O painel tem o próprio CORS (com cookie); o genérico aqui responderia o pré-voo sem credenciais.
    if (origin && c.corsOrigins.includes(origin) && !path.startsWith("/api/painel")) {
      res.setHeader("access-control-allow-origin", origin);
      res.setHeader("vary", "origin");
      res.setHeader(
        "access-control-allow-headers",
        "authorization, content-type, mcp-protocol-version, mcp-session-id",
      );
      res.setHeader("access-control-expose-headers", "mcp-session-id, www-authenticate");
      res.setHeader("access-control-allow-methods", "POST, GET, OPTIONS");
      if (req.method === "OPTIONS") {
        res.writeHead(204).end();
        return;
      }
    }
    const route = path.startsWith("/api/painel")
      ? "/api/painel"
      : path.startsWith("/mcp") || path.startsWith("/essencial/mcp")
        ? "/mcp"
        : path.startsWith("/webhook")
          ? "/webhook"
          : path.startsWith("/agenda")
            ? "/agenda"
            : path;
    res.on("finish", () =>
      inc("wvm_http_requests_total", { rota: route.length > 30 ? "outra" : route, status: String(res.statusCode) }),
    );

    const run = async () => {
      if (await oauth.route(req, res, path, url)) return;
      if (panel && (await panel.route(req, res, path, url))) return;
      // Ícone que o Claude mostra ao lado do conector (favicon do endereço do servidor).
      if (path === "/favicon.ico" && c.SITE_URL) {
        res.writeHead(302, { location: `${c.SITE_URL}/brand/logo-tile.png`, "cache-control": "public, max-age=86400" });
        res.end();
        return;
      }
      if (path === "/healthz") return send(res, 200, { ok: true, versao: VERSION, modo: c.MODE });
      if (path === "/metrics") {
        if (c.METRICS_TOKEN && !(bearer(req) && safeEqual(bearer(req)!, c.METRICS_TOKEN)))
          return send(res, 401, "não autorizado", "text/plain");
        return send(res, 200, render(), "text/plain; version=0.0.4");
      }
      if (path === "/mcp") return handleMcp(req, res);
      const mcpPath = /^\/mcp\/([A-Za-z0-9_\-.~]+)$/.exec(path);
      if (mcpPath) return handleMcp(req, res, mcpPath[1]);
      if (path === "/essencial/mcp") return handleMcp(req, res, undefined, "essencial");
      const essencialPath = /^\/essencial\/mcp\/([A-Za-z0-9_\-.~]+)$/.exec(path);
      if (essencialPath) return handleMcp(req, res, essencialPath[1], "essencial");
      const hook = /^\/webhook\/whatsapp\/([A-Za-z0-9_\-.]+)(?:\/[a-z-]+)?$/.exec(path);
      if (hook) return handleWebhook(req, res, hook[1]!);
      if (path === "/provisionamento/webhook") return handleProvisioning(req, res);
      const ics = /^\/agenda\/([A-Za-z0-9_\-.]+)\.ics$/.exec(path);
      if (ics && req.method === "GET") return handleIcs(res, ics[1]!);
      if (path === "/") return send(res, 200, { nome: "whatsapp-voice-mcp", versao: VERSION, mcp: "/mcp" });
      return send(res, 404, { ok: false, erro: "não encontrado" });
    };
    run().catch((err) => {
      if (err instanceof BodyTooLarge) return send(res, 413, { ok: false, erro: "corpo grande demais" });
      log.error("erro http", { rota: route, erro: (err as Error).message });
      send(res, 500, { ok: false, erro: "erro interno" });
    });
  });
  server.requestTimeout = 15 * 60_000;
  server.headersTimeout = 30_000;
  return server;
}
