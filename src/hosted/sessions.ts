import { join } from "node:path";
import { randomInt } from "node:crypto";
import { JsonStore } from "../util/store.js";
import { randomToken, sha256Hex } from "../util/ids.js";
import type { Tenant, TenantRegistry } from "./tenants.js";

/**
 * Acesso do cliente ao painel, sem senha: código de 6 dígitos (ou link) por e-mail e sessão por cookie.
 * Tudo guardado só como hash. Limites contra força bruta: 5 tentativas por código, 5 envios por hora.
 */

export const SESSION_TTL_MS = 30 * 24 * 60 * 60_000; // 30 dias
export const LOGIN_TTL_MS = 15 * 60_000; // 15 minutos
export const WELCOME_LINK_TTL_MS = 7 * 24 * 60 * 60_000; // link do e-mail de boas-vindas: 7 dias
const MAX_TRIES = 5;
const MAX_SENDS_PER_HOUR = 5;

interface Session {
  tenantId: string;
  expires: number;
  createdAt: number;
}

interface LoginCode {
  tenantId: string;
  codeHash: string;
  expires: number;
  tries: number;
}

interface LoginLink {
  tenantId: string;
  expires: number;
  next?: string;
}

interface SessionData {
  sessions: Record<string, Session>;
  codes: Record<string, LoginCode>; // chave: hash do e-mail
  links: Record<string, LoginLink>; // chave: hash do token do link
  sends: Record<string, number[]>; // hash do e-mail -> horários de envio
}

const empty = (): SessionData => ({ sessions: {}, codes: {}, links: {}, sends: {} });

export const normEmail = (e: string) => e.trim().toLowerCase();

function prune(d: SessionData, now: number): void {
  for (const bag of [d.sessions, d.codes, d.links] as Record<string, { expires: number }>[])
    for (const [k, v] of Object.entries(bag)) if (v.expires <= now) delete bag[k];
  for (const [k, v] of Object.entries(d.sends)) {
    const recent = v.filter((t) => now - t < 3_600_000);
    if (recent.length) d.sends[k] = recent;
    else delete d.sends[k];
  }
}

export class SessionStore {
  private readonly store: JsonStore<SessionData>;
  constructor(
    rootDir: string,
    private readonly tenants: TenantRegistry,
    private readonly clock: () => number = Date.now,
  ) {
    this.store = new JsonStore(join(rootDir, "hosted", "sessoes.json"), empty);
  }

  /** O cliente mais recente com esse e-mail (o ativo ganha de um antigo cancelado). */
  async tenantByEmail(email: string): Promise<Tenant | undefined> {
    const e = normEmail(email);
    const all = (await this.tenants.list()).filter((t) => t.email && normEmail(t.email) === e);
    const rank = (t: Tenant) => (t.estado === "desativado" ? 0 : 1);
    return all.sort((a, b) => rank(b) - rank(a) || b.criadoEm.localeCompare(a.criadoEm))[0];
  }

  /**
   * Começa o login: devolve o código e o link para mandar por e-mail, ou um motivo para não mandar.
   * Quem chama sempre responde "enviamos se o e-mail existir", para não revelar quem é cliente.
   */
  async startLogin(
    email: string,
    next?: string,
  ): Promise<{ tenant: Tenant; code: string; linkToken: string } | { motivo: "desconhecido" | "limite" }> {
    const t = await this.tenantByEmail(email);
    if (!t) return { motivo: "desconhecido" };
    const key = sha256Hex(normEmail(email));
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const linkToken = randomToken(32);
    const ok = await this.store.update((d) => {
      const now = this.clock();
      prune(d, now);
      const sends = d.sends[key] ?? [];
      if (sends.length >= MAX_SENDS_PER_HOUR) return false;
      d.sends[key] = [...sends, now];
      d.codes[key] = { tenantId: t.id, codeHash: sha256Hex(`${key}:${code}`), expires: now + LOGIN_TTL_MS, tries: 0 };
      d.links[sha256Hex(linkToken)] = { tenantId: t.id, expires: now + LOGIN_TTL_MS, next };
      return true;
    });
    return ok ? { tenant: t, code, linkToken } : { motivo: "limite" };
  }

  /** Confere o código. Cada erro gasta uma tentativa; na quinta, o código morre. */
  async verifyCode(email: string, code: string): Promise<string | undefined> {
    const key = sha256Hex(normEmail(email));
    const clean = code.replace(/\D/g, "");
    return this.store.update((d) => {
      const now = this.clock();
      prune(d, now);
      const c = d.codes[key];
      if (!c) return undefined;
      if (clean.length === 6 && sha256Hex(`${key}:${clean}`) === c.codeHash) {
        delete d.codes[key];
        return c.tenantId;
      }
      c.tries++;
      if (c.tries >= MAX_TRIES) delete d.codes[key];
      return undefined;
    });
  }

  /** Link de uso único (do e-mail). */
  async issueLink(tenantId: string, ttlMs = WELCOME_LINK_TTL_MS, next?: string): Promise<string> {
    const token = randomToken(32);
    await this.store.update((d) => {
      prune(d, this.clock());
      d.links[sha256Hex(token)] = { tenantId, expires: this.clock() + ttlMs, next };
    });
    return token;
  }

  async useLink(token: string): Promise<{ tenantId: string; next?: string } | undefined> {
    return this.store.update((d) => {
      prune(d, this.clock());
      const k = sha256Hex(token);
      const l = d.links[k];
      if (!l) return undefined;
      delete d.links[k];
      return { tenantId: l.tenantId, next: l.next };
    });
  }

  async create(tenantId: string): Promise<string> {
    const token = `wvmp_${randomToken(32)}`;
    await this.store.update((d) => {
      const now = this.clock();
      prune(d, now);
      d.sessions[sha256Hex(token)] = { tenantId, expires: now + SESSION_TTL_MS, createdAt: now };
    });
    return token;
  }

  async get(token: string | undefined): Promise<string | undefined> {
    if (!token || !token.startsWith("wvmp_")) return undefined;
    const s = (await this.store.read()).sessions[sha256Hex(token)];
    return s && s.expires > this.clock() ? s.tenantId : undefined;
  }

  async destroy(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.store.update((d) => {
      delete d.sessions[sha256Hex(token)];
    });
  }

  /** Derruba todas as sessões de um cliente (cancelamento, troca de dono). */
  async destroyAll(tenantId: string): Promise<void> {
    await this.store.update((d) => {
      for (const [k, v] of Object.entries(d.sessions)) if (v.tenantId === tenantId) delete d.sessions[k];
    });
  }
}

export const SESSION_COOKIE = "wvm_sessao";

export function readCookie(header: string | undefined, name: string): string | undefined {
  const m = new RegExp(`(?:^|;\\s*)${name}=([A-Za-z0-9_\\-]+)`).exec(header ?? "");
  return m?.[1];
}

export function sessionCookie(token: string, secure: boolean, maxAgeSec = Math.floor(SESSION_TTL_MS / 1000)): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure ? "; Secure" : ""}`;
}
