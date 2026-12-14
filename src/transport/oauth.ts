import type { IncomingMessage, ServerResponse } from "node:http";
import { join, resolve } from "node:path";
import { JsonStore } from "../util/store.js";
import { randomToken, sha256Hex } from "../util/ids.js";
import type { Runtime } from "../runtime.js";
import type { AppContext } from "../context.js";
import { STATE_MESSAGE, type Tenant } from "../hosted/tenants.js";
import { SESSION_COOKIE, readCookie, sessionCookie } from "../hosted/sessions.js";
import { emailCodigo } from "../hosted/email.js";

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

  /** Assistentes com autorização válida (renovação ainda viva) para o cliente, pelo nome que se registraram. */
  async connectedClients(tenantId: string, keyHash?: string): Promise<string[]> {
    const d = await this.store.read();
    const now = this.clock();
    const ids = new Set(
      Object.values(d.refresh)
        .filter((g) => g.sub.tenantId === tenantId && g.expires > now && (!keyHash || g.sub.keyHash === keyHash))
        .map((g) => g.clientId),
    );
    return [...new Set([...ids].map((id) => d.clients[id]?.name ?? "Assistente"))];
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

export function resourceMetadataUrl(base: string, resourcePath = ""): string {
  return `${base}/.well-known/oauth-protected-resource${resourcePath}`;
}

export function createOAuth(deps: OAuthDeps) {
  const { rt, store, send, readBody, safeEqual } = deps;
  const c = rt.config;
  const base = (req: IncomingMessage) => publicBase(req, c.PUBLIC_URL);
  const googleOn = Boolean(c.GOOGLE_CLIENT_ID && c.GOOGLE_CLIENT_SECRET && rt.sessions && c.MODE === "hosted");
  /** Botão "Entrar com Google": volta para esta mesma autorização depois do login. */
  const googleLink = (req: IncomingMessage, params: URLSearchParams): string | undefined => {
    if (!googleOn) return undefined;
    const q = new URLSearchParams();
    for (const k of HIDDEN) {
      const v = params.get(k);
      if (v != null) q.set(k, v);
    }
    return `${base(req)}/api/painel/google/inicio?volta=${encodeURIComponent(`/oauth/authorize?${q}`)}`;
  };
  const GOOGLE_ERROS: Record<string, string> = {
    sem_assinatura: "Não achamos assinatura com esse e-mail do Google. Entre com o e-mail da assinatura.",
    cancelado: "O login com Google foi cancelado.",
    erro: "Não deu para entrar com o Google. Tente de novo ou use o código por e-mail.",
  };

  function cors(res: ServerResponse): void {
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "authorization, content-type, mcp-protocol-version");
    res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
  }

  function protectedResource(req: IncomingMessage, res: ServerResponse, essencial = false): void {
    const b = base(req);
    send(res, 200, {
      resource: essencial ? `${b}/essencial/mcp` : `${b}/mcp`,
      authorization_servers: [b],
      bearer_methods_supported: ["header"],
      scopes_supported: ["whatsapp"],
      resource_name: essencial ? "WhatsApp Inbox Assistant (unofficial)" : "WhatsApp Voice MCP",
      resource_documentation: essencial ? "https://wpp.prismax.tech/inbox" : "https://wpp.prismax.tech/conector",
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

  function redirectWith(
    res: ServerResponse,
    uri: string,
    params: Record<string, string | undefined>,
    cookies: string[] = [],
  ): void {
    const u = new URL(uri);
    for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, v);
    res.writeHead(302, {
      location: u.toString(),
      "cache-control": "no-store",
      ...(cookies.length ? { "set-cookie": cookies } : {}),
    });
    res.end();
  }

  const secure = Boolean(c.PUBLIC_URL?.startsWith("https"));

  /** Cliente da sessão do painel (mesmo domínio do conector), se houver e se puder autorizar. */
  async function sessionTenant(req: IncomingMessage): Promise<Tenant | undefined> {
    if (!rt.sessions) return undefined;
    const id = await rt.sessions.get(readCookie(req.headers.cookie, SESSION_COOKIE));
    return id ? (await rt.tenants!.list()).find((t) => t.id === id) : undefined;
  }

  function subjectFromTenant(t: Tenant): Subject | { erro: string } {
    if (t.estado !== "ativo" || !t.tokenHash) {
      const painel = rt.provisioning?.panelUrl() ?? "o seu painel";
      return {
        erro:
          t.estado === "suspenso" || t.estado === "desativado"
            ? STATE_MESSAGE[t.estado]
            : `Falta conectar o seu WhatsApp. Abra ${painel}, leia o QR Code e volte aqui.`,
      };
    }
    return { tenantId: t.id, keyHash: t.tokenHash };
  }

  /** Origem do redirect_uri para o CSP: o navegador aplica form-action também ao redirecionamento depois do POST. */
  function formTarget(redirectUri: string): string {
    try {
      const u = new URL(redirectUri);
      return u.protocol === "https:" || u.protocol === "http:" ? u.origin : u.protocol;
    } catch {
      return "";
    }
  }

  function page(
    res: ServerResponse,
    status: number,
    html: string,
    csrf?: string,
    extraCookies: string[] = [],
    redirectUri?: string,
  ): void {
    const target = redirectUri ? formTarget(redirectUri) : "";
    const headers: Record<string, string> = {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
      "content-security-policy": `default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; form-action 'self'${target ? ` ${target}` : ""}; frame-ancestors 'none'; base-uri 'none'`,
    };
    const cookies = [...extraCookies];
    if (csrf)
      cookies.push(
        `wvm_csrf=${csrf}; Path=/oauth; HttpOnly; SameSite=Lax; Max-Age=1800${c.PUBLIC_URL?.startsWith("https") ? "; Secure" : ""}`,
      );
    res.writeHead(status, cookies.length ? { ...headers, "set-cookie": cookies } : headers);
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
      const st = await sessionTenant(req);
      return page(
        res,
        200,
        renderPage({
          params: url.searchParams,
          clientName: chk.client.name,
          redirectUri: chk.redirectUri,
          csrf,
          sessao: st ? { nome: st.nome, email: st.email } : undefined,
          emailLogin: Boolean(rt.sessions),
          google: googleLink(req, url.searchParams),
          erro: GOOGLE_ERROS[url.searchParams.get("google") ?? ""],
        }),
        csrf,
        [],
        chk.redirectUri,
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
    const acao = form.get("acao");
    if (acao === "cancelar") return redirectWith(res, chk.redirectUri, { error: "access_denied", state: chk.state });
    const st = await sessionTenant(req);
    const again = (status: number, extra: Partial<Parameters<typeof renderPage>[0]>, cookies: string[] = []) => {
      const csrf = randomToken(24);
      return page(
        res,
        status,
        renderPage({
          params: form,
          clientName: chk.client.name,
          redirectUri: chk.redirectUri,
          csrf,
          sessao: st ? { nome: st.nome, email: st.email } : undefined,
          emailLogin: Boolean(rt.sessions),
          google: googleLink(req, form),
          ...extra,
        }),
        csrf,
        cookies,
        chk.redirectUri,
      );
    };

    // Entrar com e-mail: manda o código e mostra o campo para digitar.
    if (acao === "codigo" && rt.sessions) {
      const email = (form.get("email") ?? "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200)
        return again(400, { erroEmail: "Confira o e-mail." });
      const r = await rt.sessions.startLogin(email);
      if (!("motivo" in r) && rt.provisioning?.mailer?.enabled) {
        const link = `${base(req)}/api/painel/entrar/link?t=${r.linkToken}`;
        await rt.provisioning.mailer.send({
          to: r.tenant.email!,
          ...emailCodigo({ nome: r.tenant.nome, codigo: r.code, link }),
        });
      }
      if ("motivo" in r && r.motivo === "limite")
        return again(429, { erroEmail: "Já mandamos vários códigos. Espere um pouco e tente de novo." });
      return again(200, { etapaCodigo: email });
    }

    let sub: Subject | { erro: string };
    const cookies: string[] = [];
    if (acao === "confirmar" && rt.sessions) {
      const email = (form.get("email") ?? "").trim();
      const id = await rt.sessions.verifyCode(email, form.get("codigo") ?? "");
      if (!id)
        return again(401, { etapaCodigo: email, erroCodigo: "Código errado ou vencido. Confira ou peça outro." });
      cookies.push(sessionCookie(await rt.sessions.create(id), secure));
      const t = await rt.tenants!.get(id);
      sub = subjectFromTenant(t);
      if ("erro" in sub) return again(403, { erro: sub.erro, sessao: { nome: t.nome, email: t.email } }, cookies);
    } else {
      const key = extractKey(form.get("chave") ?? "");
      sub = key
        ? await subjectFromKey(key)
        : st
          ? subjectFromTenant(st)
          : { erro: "Entre com o seu e-mail ou cole o link do conector." };
      if ("erro" in sub) return again(401, { erro: sub.erro });
    }
    const code = await store.issueCode({
      clientId: chk.client.id,
      redirectUri: chk.redirectUri,
      challenge: chk.challenge,
      sub,
    });
    return redirectWith(res, chk.redirectUri, { code, state: chk.state, iss: base(req) }, cookies);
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
    else if (path === "/.well-known/oauth-protected-resource/essencial/mcp") protectedResource(req, res, true);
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
  /** Quem já entrou no painel neste navegador. */
  sessao?: { nome?: string; email?: string };
  /** Modo hospedado: oferece entrar com e-mail. */
  emailLogin?: boolean;
  /** Link do "Entrar com Google", quando ligado. */
  google?: string;
  /** E-mail para o qual o código foi mandado (mostra o campo do código). */
  etapaCodigo?: string;
  erroEmail?: string;
  erroCodigo?: string;
}): string {
  const host = o.redirectUri ? new URL(o.redirectUri).host : "";
  const hidden =
    HIDDEN.map((k) => {
      const v = o.params?.get(k);
      return v == null ? "" : `<input type="hidden" name="${k}" value="${esc(v)}">`;
    }).join("") + `<input type="hidden" name="csrf" value="${esc(o.csrf ?? "")}">`;
  const form = (inner: string, extra = "") =>
    `<form method="post" action="/oauth/authorize" autocomplete="off"${extra}>${hidden}${inner}</form>`;
  const cliente = esc(o.clientName ?? "Seu assistente");
  const inicial = esc((o.clientName ?? "A").trim().charAt(0).toUpperCase() || "A");
  const cancelar = form(
    `<button type="submit" name="acao" value="cancelar" class="sec" formnovalidate>Cancelar</button>`,
  );
  // Edição essencial (diretório do Claude): só lê e prepara; quem envia é a própria pessoa.
  const essencial = /\/essencial\/mcp\/?$/.test(o.params?.get("resource") ?? "");
  const produto = essencial ? "WhatsApp Inbox Assistant" : "WhatsApp Voice MCP";
  const G_ICON =
    '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  const googleBtn = o.google
    ? `<a class="google" href="${esc(o.google)}">${G_ICON}<span>Entrar com Google</span></a><p class="ou"><span>ou</span></p>`
    : "";
  const permissoes = essencial
    ? `<ul class="ok">
        <li>Ler e resumir as suas conversas</li>
        <li>Preparar respostas no seu jeito de escrever</li>
        <li>Nunca envia nada: quem envia é você, no WhatsApp</li>
      </ul>`
    : `<ul class="ok">
        <li>Ler e resumir as suas conversas</li>
        <li>Preparar mensagens e áudios com a sua voz</li>
        <li>Enviar só depois que você aprovar cada envio</li>
      </ul>`;
  const chaveForm = (
    aberto: boolean,
  ) => `<details class="alt"${aberto ? " open" : ""}><summary>Tenho o link do conector</summary>
        ${form(`<label for="chave">Link do seu conector</label>
        <input id="chave" name="chave" type="password" required placeholder="https://mcp.prismax.tech/mcp/…">
        <button type="submit" name="acao" value="autorizar">Autorizar com o link</button>`)}
      </details>`;

  let corpo: string;
  if (o.erroFatal) {
    corpo = `<h1>Não deu para conectar</h1><p class="lead">${esc(o.erroFatal)}</p>`;
  } else if (o.etapaCodigo) {
    corpo = `<h1>Confira o seu e-mail</h1>
      <p class="lead">Se <b>${esc(o.etapaCodigo)}</b> for de um assinante, chegou um código de 6 dígitos. Digite aqui para conectar.</p>
      ${form(`<input type="hidden" name="email" value="${esc(o.etapaCodigo)}">
        <label for="codigo">Código</label>
        <input id="codigo" name="codigo" class="codigo" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" required autofocus placeholder="000000" ${o.erroCodigo ? 'aria-invalid="true" aria-describedby="erro"' : ""}>
        ${o.erroCodigo ? `<p id="erro" class="erro" role="alert">${esc(o.erroCodigo)}</p>` : ""}
        <button type="submit" name="acao" value="confirmar">Confirmar e autorizar</button>`)}
      ${form(`<input type="hidden" name="email" value="${esc(o.etapaCodigo)}"><button type="submit" name="acao" value="codigo" class="sec" formnovalidate>Mandar outro código</button>`)}`;
  } else if (o.sessao) {
    const quem = [o.sessao.nome, o.sessao.email]
      .filter(Boolean)
      .map((x) => esc(x!))
      .join(" · ");
    corpo = `<h1>Conectar seu WhatsApp</h1>
      <p class="lead"><b>${cliente}</b> quer acessar o seu ${produto}.</p>
      ${permissoes}
      <div class="conta"><span class="bola">✓</span><div><small>Conectando a conta</small><b>${quem || "sua assinatura"}</b></div></div>
      ${o.erro ? `<p class="erro" role="alert">${esc(o.erro)}</p>` : ""}
      ${form(`<button type="submit" name="acao" value="autorizar">Autorizar</button>`)}
      ${cancelar}
      ${o.emailLogin ? `<details class="alt"><summary>Não é você? Entrar com outra conta</summary>${o.google ? `<div class="g-alt">${googleBtn}</div>` : ""}${form(`<label for="email">Seu e-mail de assinante</label><input id="email" name="email" type="email" required autocomplete="email" placeholder="voce@email.com"><button type="submit" name="acao" value="codigo">Receber código</button>`)}</details>` : ""}`;
  } else if (o.emailLogin) {
    corpo = `<h1>Conectar seu WhatsApp</h1>
      <p class="lead"><b>${cliente}</b> quer acessar o seu ${produto}.</p>
      ${permissoes}
      ${o.erro ? `<p class="erro" role="alert">${esc(o.erro)}</p>` : ""}
      ${googleBtn}
      ${form(`<label for="email">Seu e-mail de assinante</label>
        <input id="email" name="email" type="email" required autocomplete="email" inputmode="email" placeholder="voce@email.com" ${o.erroEmail ? 'aria-invalid="true" aria-describedby="erro-email"' : ""}>
        ${o.erroEmail ? `<p id="erro-email" class="erro" role="alert">${esc(o.erroEmail)}</p>` : ""}
        <p class="dica">Mandamos um código de 6 dígitos para confirmar que é você.</p>
        <button type="submit" name="acao" value="codigo">Receber código</button>`)}
      ${cancelar}
      ${chaveForm(false)}
      <p class="dica">Ainda não assina? <a href="https://wpp.prismax.tech/assinar" target="_blank" rel="noopener">Conheça o plano Tudo pronto</a>.</p>`;
  } else {
    corpo = `<h1>Conectar seu WhatsApp</h1>
      <p class="lead"><b>${cliente}</b> quer acessar o seu ${produto}.</p>
      ${permissoes}
      ${o.erro ? `<p class="erro" role="alert">${esc(o.erro)}</p>` : ""}
      ${chaveForm(true)}
      ${cancelar}`;
  }

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Conectar · ${produto}</title><meta name="robots" content="noindex">
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:28px 18px;color:#24212e;font:15px/1.55 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:radial-gradient(900px 500px at 85% -10%,#ece4ff 0%,transparent 60%),radial-gradient(700px 400px at -10% 110%,#f1ecff 0%,transparent 60%),#fafaf9}
main{width:100%;max-width:440px;background:#fff;border:1px solid #ebe8f2;border-radius:24px;padding:30px 30px 26px;box-shadow:0 30px 60px -40px rgba(59,31,154,.35)}
.par{display:flex;align-items:center;gap:10px;margin-bottom:22px}.par .fio{flex:1;height:2px;background:repeating-linear-gradient(90deg,#d9cffd 0 6px,transparent 6px 11px)}
.par .app{width:44px;height:44px;border-radius:13px;display:grid;place-items:center;flex:none}.par .ia{background:#f3efff;color:#5b2fd6;font-weight:800;font-size:18px;border:1px solid #e4dcff}
h1{font-family:Manrope,Inter,system-ui,sans-serif;font-weight:700;font-size:25px;line-height:1.2;letter-spacing:-.4px;margin:0 0 8px;color:#17141f}
.lead{color:#4a4656;margin:0 0 14px}
.ok{list-style:none;padding:14px 16px;margin:0 0 18px;background:#faf8ff;border:1px solid #efeaff;border-radius:16px}.ok li{padding-left:26px;position:relative;margin:5px 0;color:#2b2638;font-size:14px}
.ok li:before{content:"";position:absolute;left:0;top:4px;width:16px;height:16px;border-radius:50%;background:#7243ec url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12.5 10 17.5 19 7'/%3E%3C/svg%3E") center/10px no-repeat}
.conta{display:flex;align-items:center;gap:12px;padding:12px 14px;border:1px solid #e6f4ea;background:#f4fbf6;border-radius:14px;margin:0 0 16px}.conta .bola{width:28px;height:28px;border-radius:50%;background:#1f9d55;color:#fff;display:grid;place-items:center;font-weight:800;font-size:14px;flex:none}
.conta small{display:block;color:#5d6b62;font-size:12px}.conta b{display:block;font-size:14px;color:#17141f;word-break:break-word}
label{display:block;font-weight:600;font-size:13px;color:#4a4656;margin:2px 0 6px}
input[type=password],input[type=email],input.codigo{width:100%;height:48px;padding:0 14px;border:1px solid #dedae8;border-radius:12px;font:inherit;background:#fff;color:#17141f}
input.codigo{font-size:24px;letter-spacing:10px;text-align:center;font-weight:700}
input:focus{outline:none;border-color:#7243ec;box-shadow:0 0 0 4px rgba(114,67,236,.14)}
.dica{font-size:13px;color:#6b6479;margin:8px 0 14px}.dica a{color:#6232e0}.erro{color:#b42318;font-size:14px;margin:8px 0 6px}
button{width:100%;margin-top:6px;border:0;border-radius:999px;padding:14px 18px;font:inherit;font-weight:700;font-size:15px;color:#fff;cursor:pointer;background:linear-gradient(180deg,#945cec,#6524ce);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 0 0 3px #e9e4f6,0 10px 24px -10px rgba(101,36,206,.7)}
button:hover{filter:brightness(1.06)}button:focus-visible{outline:3px solid #b9a2ff;outline-offset:3px}
button.sec{background:transparent;color:#4a4656;box-shadow:none;font-weight:600;margin-top:2px}
a.google{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;padding:12px 16px;border:1px solid #dadce0;border-radius:999px;background:#fff;color:#1f1f1f;font-weight:600;text-decoration:none;font-size:15px;margin:6px 0 0}a.google:hover{background:#f8f8fb;border-color:#c9c4d6}a.google:focus-visible{outline:3px solid #b9a6ff;outline-offset:2px}
p.ou{display:flex;align-items:center;gap:10px;color:#8a8597;font-size:13px;margin:14px 0 6px}p.ou::before,p.ou::after{content:"";flex:1;height:1px;background:#eeebf3}.g-alt{margin-top:12px}
details.alt{margin-top:14px;border-top:1px solid #f0edf5;padding-top:12px}details.alt summary{cursor:pointer;color:#6232e0;font-size:14px;font-weight:600}details.alt form{margin-top:12px}
.rodape{font-size:12.5px;color:#7a7588;margin:18px 0 0;text-align:center}
</style></head><body><main>
<div class="par" aria-hidden="true"><span class="app"><svg width="44" height="44" viewBox="0 0 512 512"><rect width="512" height="512" rx="120" fill="#0E0D14"/><g transform="translate(77 77) scale(.7)"><path fill="#FF5A1F" d="M56 184A128 128 0 0 1 184 56H328A128 128 0 0 1 456 184V276A128 128 0 0 1 328 404H136L56 456Z"/><rect x="108" y="188" width="40" height="84" rx="20" fill="#0E0D14"/><rect x="172" y="146" width="40" height="168" rx="20" fill="#0E0D14"/><rect x="236" y="118" width="40" height="224" rx="20" fill="#0E0D14"/><rect x="300" y="164" width="40" height="132" rx="20" fill="#0E0D14"/><rect x="364" y="196" width="40" height="68" rx="20" fill="#0E0D14"/></g></svg></span><span class="fio"></span><span class="app ia">${inicial}</span></div>
${corpo}
${host ? `<p class="rodape">Depois de autorizar, você volta para <b>${esc(host)}</b>. Dá para desconectar quando quiser, no próprio assistente.</p>` : ""}
</main></body></html>`;
}
