import { randomBytes } from "node:crypto";

/**
 * Entrar com Google (OpenID Connect, fluxo de código). Só pedimos "openid email": o Google confirma
 * o e-mail e nós procuramos a assinatura com ele. O id_token vem direto do endpoint de token do
 * Google por HTTPS com o nosso segredo, então basta conferir emissor, público, validade e e-mail
 * verificado (OpenID Connect Core 3.1.3.7).
 */

const AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN = "https://oauth2.googleapis.com/token";
const ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);

export const GOOGLE_COOKIE = "wvm_google";

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function googleAuthUrl(g: GoogleConfig, state: string): string {
  const q = new URLSearchParams({
    client_id: g.clientId,
    redirect_uri: g.redirectUri,
    response_type: "code",
    scope: "openid email",
    state,
    prompt: "select_account",
  });
  return `${AUTH}?${q}`;
}

export function newState(): string {
  return randomBytes(24).toString("base64url");
}

/** Cookie curto que guarda o state e para onde voltar (só caminhos nossos). */
export function stateCookie(state: string, volta: string, secure: boolean, maxAge = 600): string {
  const v = `${state}.${Buffer.from(volta).toString("base64url")}`;
  return `${GOOGLE_COOKIE}=${v}; Path=/api/painel/google; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

export function readStateCookie(header: string | undefined): { state: string; volta: string } | undefined {
  const raw = new RegExp(`(?:^|;\\s*)${GOOGLE_COOKIE}=([A-Za-z0-9_\\-.]+)`).exec(header ?? "")?.[1];
  if (!raw) return undefined;
  const dot = raw.indexOf(".");
  if (dot <= 0) return undefined;
  try {
    return { state: raw.slice(0, dot), volta: Buffer.from(raw.slice(dot + 1), "base64url").toString("utf8") };
  } catch {
    return undefined;
  }
}

/** Volta só para a página de autorização deste servidor; o resto vai para o painel. */
export function safeReturn(volta: string | null | undefined): string {
  if (!volta) return "";
  return /^\/oauth\/authorize\?[^\s<>"]*$/.test(volta) ? volta : "";
}

function decodePayload(jwt: string): Record<string, unknown> {
  const part = jwt.split(".")[1];
  if (!part) throw new Error("id_token sem conteúdo");
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
}

/** Troca o código pelo e-mail verificado da conta Google. */
export async function emailFromCode(
  g: GoogleConfig,
  code: string,
  fetchFn: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<string> {
  const r = await fetchFn(TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: g.clientId,
      client_secret: g.clientSecret,
      redirect_uri: g.redirectUri,
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`Google recusou o código (${r.status})`);
  const body = (await r.json()) as { id_token?: string };
  if (!body.id_token) throw new Error("Google não devolveu id_token");
  const p = decodePayload(body.id_token);
  if (!ISSUERS.has(String(p.iss))) throw new Error("emissor inválido");
  const aud = Array.isArray(p.aud) ? p.aud : [p.aud];
  if (!aud.includes(g.clientId)) throw new Error("público inválido");
  if (typeof p.exp !== "number" || p.exp * 1000 < now()) throw new Error("id_token vencido");
  if (p.email_verified !== true && p.email_verified !== "true") throw new Error("e-mail não verificado");
  const email = String(p.email ?? "").trim();
  if (!email) throw new Error("sem e-mail");
  return email;
}
