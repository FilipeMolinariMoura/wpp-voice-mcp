import type { IncomingMessage, ServerResponse } from "node:http";
import { join, resolve } from "node:path";
import { JsonStore } from "../util/store.js";
import { randomToken, sha256Hex } from "../util/ids.js";
import type { Runtime } from "../runtime.js";
import type { AppContext } from "../context.js";
import { STATE_MESSAGE } from "../hosted/tenants.js";

/**
 * Login OAuth 2.1 do conector (Authorization Code + PKCE S256, com registro dinâmico de cliente).
 *
 * É o que o diretório de conectores do Claude pede: o usuário clica em "Conectar", cai numa
 * página nossa, cola o link ou a chave do conector que recebeu no WhatsApp e volta autorizado.
 * O link antigo (/mcp/<token>) continua valendo; o OAuth só dá outro caminho até o mesmo cliente.
 *
 * Nada de segredo em texto puro: códigos, tokens de acesso e de renovação ficam só como hash.
 * Se o cliente gerar uma chave nova (admin `ativar`), as autorizações antigas deixam de valer.
 */

export const ACCESS_TTL_MS = 60 * 60_000; // 1 hora
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60_000; // 30 dias
export const CODE_TTL_MS = 10 * 60_000; // 10 minutos
const MAX_CLIENTS = 5_000;

/** Quem a autorização representa: o cliente hospedado (com o hash da chave dele) ou o modo local. */
export interface Subject {
  tenantId: string;
  keyHash: string;
}

interface OAuthClient {
  id: string;
  name: string;
  redirectUris: string[];
  authMethod: "none" | "client_secret_post";
  secretHash?: string;
  createdAt: number;
}

interface CodeGrant {
  clientId: string;
  redirectUri: string;
  challenge: string;
  sub: Subject;
  expires: number;
}

interface TokenGrant {
  clientId: string;
  sub: Subject;
  expires: number;
}

interface OAuthData {
  clients: Record<string, OAuthClient>;
  codes: Record<string, CodeGrant>;
  access: Record<string, TokenGrant>;
  refresh: Record<string, TokenGrant>;
}

const empty = (): OAuthData => ({ clients: {}, codes: {}, access: {}, refresh: {} });

function prune(d: OAuthData, now: number): void {
  for (const bag of [d.codes, d.access, d.refresh] as Record<string, { expires: number }>[]) {
    for (const [k, v] of Object.entries(bag)) if (v.expires <= now) delete bag[k];
  }
  const ids = Object.keys(d.clients);
  if (ids.length > MAX_CLIENTS) {
    ids
      .sort((a, b) => d.clients[a]!.createdAt - d.clients[b]!.createdAt)
      .slice(0, ids.length - MAX_CLIENTS)
      .forEach((id) => delete d.clients[id]);
  }
}

/** Só https, ou http em localhost/127.0.0.1 (clientes de desenvolvimento). Nada de fragmento. */
export function validRedirectUri(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.hash) return false;
  if (u.protocol === "https:") return true;
  return u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
}

/** Aceita o link do conector inteiro (…/mcp/<chave>) ou só a chave. */
export function extractKey(input: string): string | undefined {
  const s = input.trim();
  const m = /\/mcp\/([A-Za-z0-9_\-.~]+)\/?$/.exec(s);
  const key = m ? m[1]! : s;
  return /^[A-Za-z0-9_\-.~]{16,200}$/.test(key) ? key : undefined;
}

function pkceS256(verifier: string): string {
  return Buffer.from(sha256Hex(verifier), "hex").toString("base64url");
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

export class OAuthStore {
  private readonly store: JsonStore<OAuthData>;
  constructor(
    dataDir: string,
    private readonly clock: () => number = Date.now,
  ) {
    this.store = new JsonStore(join(resolve(dataDir), "oauth", "oauth.json"), empty);
  }

  async register(input: {
    name: string;
    redirectUris: string[];
    authMethod: OAuthClient["authMethod"];
  }): Promise<{ client: OAuthClient; secret?: string }> {
    const id = `wvmc_${randomToken(16)}`;
    const secret = input.authMethod === "client_secret_post" ? `wvms_${randomToken(32)}` : undefined;
    const client: OAuthClient = {
      id,
      name: input.name,
      redirectUris: input.redirectUris,
      authMethod: input.authMethod,
      secretHash: secret ? sha256Hex(secret) : undefined,
      createdAt: this.clock(),
    };
    await this.store.update((d) => {
      prune(d, this.clock());
      d.clients[id] = client;
    });
    return { client, secret };
  }

  async client(id: string): Promise<OAuthClient | undefined> {
    return (await this.store.read()).clients[id];
  }

  async issueCode(g: Omit<CodeGrant, "expires">): Promise<string> {
    const code = randomToken(32);
    await this.store.update((d) => {
      prune(d, this.clock());
      d.codes[sha256Hex(code)] = { ...g, expires: this.clock() + CODE_TTL_MS };
    });
    return code;
  }

  /** Troca o código (uso único) por tokens. Devolve undefined se algo não bater. */
  async exchangeCode(code: string, clientId: string, redirectUri: string, verifier: string) {
    return this.store.update((d) => {
      const now = this.clock();
      prune(d, now);
      const key = sha256Hex(code);
      const g = d.codes[key];
      if (!g) return undefined;
      delete d.codes[key]; // uso único, mesmo se falhar adiante
      if (g.clientId !== clientId || g.redirectUri !== redirectUri) return undefined;
      if (!verifier || pkceS256(verifier) !== g.challenge) return undefined;
      return { tokens: this.mint(d, clientId, g.sub, now), sub: g.sub };
    });
  }

  /** Renovação com rotação: o token de renovação usado deixa de valer. */
  async refresh(token: string, clientId: string) {
    return this.store.update((d) => {
      const now = this.clock();
      prune(d, now);
      const key = sha256Hex(token);
      const g = d.refresh[key];
      if (!g || g.clientId !== clientId) return undefined;
      delete d.refresh[key];
      return { tokens: this.mint(d, clientId, g.sub, now), sub: g.sub };
    });
  }

  async lookupAccess(token: string): Promise<Subject | undefined> {
    const g = (await this.store.read()).access[sha256Hex(token)];
    return g && g.expires > this.clock() ? g.sub : undefined;
  }

  private mint(d: OAuthData, clientId: string, sub: Subject, now: number) {
    const access = `wvma_${randomToken(32)}`;
    const refresh = `wvmr_${randomToken(32)}`;
    d.access[sha256Hex(access)] = { clientId, sub, expires: now + ACCESS_TTL_MS };
    d.refresh[sha256Hex(refresh)] = { clientId, sub, expires: now + REFRESH_TTL_MS };
    return {
      access_token: access,
      token_type: "Bearer",
      expires_in: Math.floor(ACCESS_TTL_MS / 1000),
      refresh_token: refresh,
    };
  }
}

type Send = (res: ServerResponse, status: number, body: unknown, type?: string) => void;
type ReadBody = (req: IncomingMessage, max: number) => Promise<string>;

export interface OAuthDeps {
  rt: Runtime;
  store: OAuthStore;
  send: Send;
  readBody: ReadBody;
  safeEqual: (a: string, b: string) => boolean;
}

/** Endereço público: PUBLIC_URL, ou o que o proxy informou (modo local sem PUBLIC_URL). */
export function publicBase(req: IncomingMessage, configured?: string): string {
  if (configured) return configured.replace(/\/+$/, "");
  const proto = String(req.headers["x-forwarded-proto"] ?? "http")
    .split(",")[0]!
    .trim();
  const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost")
    .split(",")[0]!
    .trim();
  return `${proto}://${host}`;
}

export function resourceMetadataUrl(base: string): string {
  return `${base}/.well-known/oauth-protected-resource`;
}

export function createOAuth(deps: OAuthDeps) {
  const { rt, store, send, readBody, safeEqual } = deps;
  const c = rt.config;
  const base = (req: IncomingMessage) => publicBase(req, c.PUBLIC_URL);

  function cors(res: ServerResponse): void {
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "authorization, content-type, mcp-protocol-version");
    res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
  }

  function protectedResource(req: IncomingMessage, res: ServerResponse): void {
    const b = base(req);
    send(res, 200, {
      resource: `${b}/mcp`,
      authorization_servers: [b],
      bearer_methods_supported: ["header"],
      scopes_supported: ["whatsapp"],
      resource_name: "WhatsApp Voice MCP",
      resource_documentation: "https://wpp.prismax.tech/conector",
    });
  }

  function authServer(req: IncomingMessage, res: ServerResponse): void {
    const b = base(req);
    send(res, 200, {
      issuer: b,
      authorization_endpoint: `${b}/oauth/authorize`,
      token_endpoint: `${b}/oauth/token`,
      registration_endpoint: `${b}/oauth/register`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none", "client_secret_post"],
      scopes_supported: ["whatsapp"],
      service_documentation: "https://wpp.prismax.tech/conector",
    });
  }

  async function register(req: IncomingMessage, res: ServerResponse): Promise<void> {
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(await readBody(req, 16_000)) as Record<string, unknown>;
    } catch {
      return send(res, 400, { error: "invalid_client_metadata", error_description: "JSON inválido." });
    }
    const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris.filter((u) => typeof u === "string") : [];
    if (uris.length === 0 || uris.length > 10 || !uris.every((u) => validRedirectUri(u as string))) {
      return send(res, 400, {
        error: "invalid_redirect_uri",
        error_description: "Use redirect_uris com https (ou http em localhost).",
      });
    }
    const method = body.token_endpoint_auth_method === "client_secret_post" ? "client_secret_post" : "none";
    const name = typeof body.client_name === "string" ? body.client_name.slice(0, 80) : "Assistente";
    const { client, secret } = await store.register({ name, redirectUris: uris as string[], authMethod: method });
    send(res, 201, {
      client_id: client.id,
      ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
      client_id_issued_at: Math.floor(client.createdAt / 1000),
      client_name: client.name,
      redirect_uris: client.redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: client.authMethod,
    });
  }

  /** Confere os parâmetros de /oauth/authorize. Erro antes de validar o redirect vira página, nunca redirect. */
  async function checkAuthorize(p: URLSearchParams) {
    const client = await store.client(p.get("client_id") ?? "");
    if (!client) return { page: "Este pedido de conexão não é válido (cliente desconhecido). Tente conectar de novo." };
    const redirectUri = p.get("redirect_uri") ?? (client.redirectUris.length === 1 ? client.redirectUris[0]! : "");
    if (!client.redirectUris.includes(redirectUri))
      return { page: "Este pedido de conexão não é válido (endereço de retorno). Tente conectar de novo." };
    const state = p.get("state") ?? undefined;
    if (p.get("response_type") !== "code") return { redirect: redirectUri, state, error: "unsupported_response_type" };
    const challenge = p.get("code_challenge") ?? "";
    if (p.get("code_challenge_method") !== "S256" || !/^[A-Za-z0-9_-]{43,128}$/.test(challenge))
      return { redirect: redirectUri, state, error: "invalid_request" };
    return { client, redirectUri, state, challenge };
  }

  function redirectWith(res: ServerResponse, uri: string, params: Record<string, string | undefined>): void {
    const u = new URL(uri);
    for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
    res.writeHead(302, { location: u.toString(), "cache-control": "no-store" });
    res.end();
  }

  function page(res: ServerResponse, status: number, html: string, csrf?: string): void {
    const headers: Record<string, string> = {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
      "content-security-policy":
        "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    };
    if (csrf)
      headers["set-cookie"] =
        `wvm_csrf=${csrf}; Path=/oauth; HttpOnly; SameSite=Lax; Max-Age=1800${c.PUBLIC_URL?.startsWith("https") ? "; Secure" : ""}`;
    res.writeHead(status, headers);
    res.end(html);
  }

  async function subjectFromKey(key: string): Promise<Subject | { erro: string }> {
    if (c.MODE === "local") {
      return c.MCP_AUTH_TOKEN && safeEqual(key, c.MCP_AUTH_TOKEN)
        ? { tenantId: "local", keyHash: sha256Hex(key) }
        : { erro: "Essa chave não confere. Copie de novo o link do conector." };
    }
    const t = await rt.tenants!.findByToken(key);
    if (!t) return { erro: "Essa chave não confere. Copie de novo o link do conector que chegou no seu WhatsApp." };
    if (t.estado !== "ativo") return { erro: STATE_MESSAGE[t.estado] };
    return { tenantId: t.id, keyHash: t.tokenHash! };
  }

  async function authorize(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    if (req.method === "GET") {
      const chk = await checkAuthorize(url.searchParams);
      if ("page" in chk) return page(res, 400, renderPage({ erroFatal: chk.page }));
      if ("error" in chk) return redirectWith(res, chk.redirect!, { error: chk.error, state: chk.state });
      const csrf = randomToken(24);
      return page(
        res,
        200,
        renderPage({ params: url.searchParams, clientName: chk.client.name, redirectUri: chk.redirectUri, csrf }),
        csrf,
      );
    }
    if (req.method !== "POST") return send(res, 405, { error: "invalid_request" });
    const form = new URLSearchParams(await readBody(req, 16_000));
    const cookie = /(?:^|;\s*)wvm_csrf=([A-Za-z0-9_-]+)/.exec(req.headers.cookie ?? "")?.[1];
    const sent = form.get("csrf") ?? "";
    if (!cookie || !sent || !safeEqual(cookie, sent))
      return page(
        res,
        400,
        renderPage({ erroFatal: "A página expirou. Volte ao assistente e clique em conectar de novo." }),
      );
    const chk = await checkAuthorize(form);
    if ("page" in chk) return page(res, 400, renderPage({ erroFatal: chk.page }));
    if ("error" in chk) return redirectWith(res, chk.redirect!, { error: chk.error, state: chk.state });
    if (form.get("acao") === "cancelar")
      return redirectWith(res, chk.redirectUri, { error: "access_denied", state: chk.state });
    const key = extractKey(form.get("chave") ?? "");
    const sub = key
      ? await subjectFromKey(key)
      : { erro: "Cole o link do conector (ele termina com /mcp/ e uma sequência de letras)." };
    if ("erro" in sub) {
      const csrf = randomToken(24);
      return page(
        res,
        401,
        renderPage({ params: form, clientName: chk.client.name, redirectUri: chk.redirectUri, csrf, erro: sub.erro }),
        csrf,
      );
    }
    const code = await store.issueCode({
      clientId: chk.client.id,
      redirectUri: chk.redirectUri,
      challenge: chk.challenge,
      sub,
    });
    return redirectWith(res, chk.redirectUri, { code, state: chk.state, iss: base(req) });
  }

  async function token(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method !== "POST") return send(res, 405, { error: "invalid_request" });
    const raw = await readBody(req, 16_000);
    const type = String(req.headers["content-type"] ?? "");
    let p: URLSearchParams;
    if (type.includes("application/json")) {
      try {
        p = new URLSearchParams(JSON.parse(raw) as Record<string, string>);
      } catch {
        return send(res, 400, { error: "invalid_request" });
      }
    } else p = new URLSearchParams(raw);
    const clientId = p.get("client_id") ?? "";
    const client = await store.client(clientId);
    if (!client) return send(res, 401, { error: "invalid_client" });
    if (client.authMethod === "client_secret_post") {
      const secret = p.get("client_secret") ?? "";
      if (!secret || !client.secretHash || !safeEqual(sha256Hex(secret), client.secretHash))
        return send(res, 401, { error: "invalid_client" });
    }
    const grant = p.get("grant_type");
    let out;
    if (grant === "authorization_code") {
      out = await store.exchangeCode(
        p.get("code") ?? "",
        clientId,
        p.get("redirect_uri") ?? "",
        p.get("code_verifier") ?? "",
      );
    } else if (grant === "refresh_token") {
      out = await store.refresh(p.get("refresh_token") ?? "", clientId);
    } else return send(res, 400, { error: "unsupported_grant_type" });
    // Chave trocada, assinatura suspensa ou cliente removido: não emite nada.
    if (!out || "status" in (await contextFor(out.sub))) return send(res, 400, { error: "invalid_grant" });
    send(res, 200, { ...out.tokens, scope: "whatsapp" });
  }

  /** Converte o dono do token de acesso no contexto do cliente, conferindo estado e chave atual. */
  async function contextFor(sub: Subject): Promise<AppContext | { status: number; message: string }> {
    if (c.MODE === "local") {
      return sub.tenantId === "local" && c.MCP_AUTH_TOKEN && sub.keyHash === sha256Hex(c.MCP_AUTH_TOKEN)
        ? rt.localContext()
        : { status: 401, message: "Autorização expirada. Conecte de novo." };
    }
    const t = (await rt.tenants!.list()).find((x) => x.id === sub.tenantId);
    if (!t || !t.tokenHash || t.tokenHash !== sub.keyHash)
      return { status: 401, message: "Autorização expirada. Conecte de novo." };
    if (t.estado !== "ativo") return { status: 403, message: STATE_MESSAGE[t.estado] };
    return rt.tenantContext(t);
  }

  /** Para o /mcp: se o bearer for um token OAuth nosso, resolve; senão devolve undefined (cai no caminho antigo). */
  async function resolveAccess(
    tokenValue: string,
  ): Promise<AppContext | { status: number; message: string } | undefined> {
    if (!tokenValue.startsWith("wvma_")) return undefined;
    const sub = await store.lookupAccess(tokenValue);
    if (!sub) return { status: 401, message: "Autorização expirada. Conecte de novo." };
    return contextFor(sub);
  }

  /** Roteia /.well-known/* e /oauth/*. Devolve false se o caminho não é dele. */
  async function route(req: IncomingMessage, res: ServerResponse, path: string, url: URL): Promise<boolean> {
    const isMeta = path.startsWith("/.well-known/oauth-");
    const isOAuth = path === "/oauth/register" || path === "/oauth/token" || path === "/oauth/authorize";
    if (!isMeta && !isOAuth) return false;
    if (isMeta || path !== "/oauth/authorize") {
      cors(res);
      if (req.method === "OPTIONS") {
        res.writeHead(204).end();
        return true;
      }
    }
    if (path === "/.well-known/oauth-protected-resource" || path === "/.well-known/oauth-protected-resource/mcp")
      protectedResource(req, res);
    else if (path === "/.well-known/oauth-authorization-server") authServer(req, res);
    else if (path === "/oauth/register") {
      if (req.method !== "POST") send(res, 405, { error: "invalid_request" });
      else await register(req, res);
    } else if (path === "/oauth/token") await token(req, res);
    else if (path === "/oauth/authorize") await authorize(req, res, url);
    else send(res, 404, { ok: false, erro: "não encontrado" });
    return true;
  }

  return { route, resolveAccess, base };
}

/* ---------- página de autorização (sem JavaScript, no visual da landing) ---------- */

const HIDDEN = [
  "response_type",
  "client_id",
  "redirect_uri",
  "state",
  "code_challenge",
  "code_challenge_method",
  "scope",
  "resource",
];

function renderPage(o: {
  params?: URLSearchParams;
  clientName?: string;
  redirectUri?: string;
  csrf?: string;
  erro?: string;
  erroFatal?: string;
}): string {
  const host = o.redirectUri ? new URL(o.redirectUri).host : "";
  const hidden = HIDDEN.map((k) => {
    const v = o.params?.get(k);
    return v == null ? "" : `<input type="hidden" name="${k}" value="${esc(v)}">`;
  }).join("");
  const body = o.erroFatal
    ? `<h1>Não deu para conectar</h1><p class="lead">${esc(o.erroFatal)}</p>`
    : `<h1>Conectar seu WhatsApp</h1>
      <p class="lead"><b>${esc(o.clientName ?? "Seu assistente")}</b> quer acessar o seu WhatsApp Voice MCP.</p>
      <ul class="ok">
        <li>Ler e resumir as suas conversas</li>
        <li>Preparar mensagens e áudios com a sua voz</li>
        <li>Enviar só depois que você aprovar cada envio</li>
      </ul>
      <form method="post" action="/oauth/authorize" autocomplete="off">
        ${hidden}<input type="hidden" name="csrf" value="${esc(o.csrf ?? "")}">
        <label for="chave">Link do seu conector</label>
        <input id="chave" name="chave" type="password" required placeholder="Cole aqui o link que chegou no seu WhatsApp" ${o.erro ? 'aria-invalid="true" aria-describedby="erro"' : ""}>
        ${o.erro ? `<p id="erro" class="erro" role="alert">${esc(o.erro)}</p>` : ""}
        <p class="dica">Ele chegou na mensagem de boas-vindas, quando você assinou. Perdeu? Fale com o suporte em wpp.prismax.tech/conector.</p>
        <button type="submit" name="acao" value="autorizar">Autorizar</button>
        <button type="submit" name="acao" value="cancelar" class="sec" formnovalidate>Cancelar</button>
      </form>
      <p class="rodape">Você volta para <b>${esc(host)}</b> depois de autorizar. Pode desconectar quando quiser, no próprio assistente.</p>`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Conectar · WhatsApp Voice MCP</title><meta name="robots" content="noindex">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#fafaf9;color:#17141f;font:16px/1.5 Manrope,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
main{width:100%;max-width:440px;background:#fff;border:1px solid #ece9f3;border-radius:20px;padding:32px;box-shadow:0 10px 30px rgba(111,66,255,.08)}
.marca{display:flex;align-items:center;gap:10px;font-weight:800;margin-bottom:20px}.marca svg{flex:none}
h1{font-size:24px;line-height:1.2;margin:0 0 8px}.lead{color:#4a4458;margin:0 0 16px}
.ok{list-style:none;padding:0;margin:0 0 20px}.ok li{padding-left:26px;position:relative;margin:6px 0;color:#2b2638}.ok li:before{content:"";position:absolute;left:0;top:6px;width:14px;height:14px;border-radius:50%;background:#6f42ff;opacity:.9}
label{display:block;font-weight:700;margin-bottom:6px}input[type=password]{width:100%;padding:12px 14px;border:1px solid #d9d4e6;border-radius:12px;font:inherit}input:focus{outline:2px solid #8056ff;outline-offset:1px}
.dica{font-size:14px;color:#6b6479;margin:8px 0 20px}.erro{color:#b42318;font-size:14px;margin:8px 0 0}
button{width:100%;border:0;border-radius:999px;padding:13px 18px;font:inherit;font-weight:800;color:#fff;background:linear-gradient(135deg,#6f42ff,#8056ff);cursor:pointer}
button.sec{background:transparent;color:#4a4458;margin-top:8px;font-weight:600}.rodape{font-size:13px;color:#6b6479;margin:20px 0 0}
</style></head><body><main><div class="marca"><svg width="32" height="32" viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="112" fill="#0E0D14"/><g transform="translate(77 77) scale(.7)"><path fill="#FF5A1F" d="M56 184A128 128 0 0 1 184 56H328A128 128 0 0 1 456 184V276A128 128 0 0 1 328 404H136L56 456Z"/><rect x="108" y="188" width="40" height="84" rx="20" fill="#0E0D14"/><rect x="172" y="146" width="40" height="168" rx="20" fill="#0E0D14"/><rect x="236" y="118" width="40" height="224" rx="20" fill="#0E0D14"/><rect x="300" y="164" width="40" height="132" rx="20" fill="#0E0D14"/><rect x="364" y="196" width="40" height="68" rx="20" fill="#0E0D14"/></g></svg>WhatsApp Voice MCP</div>${body}</main></body></html>`;
}
