import { afterEach, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type http from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { loadConfig } from "../src/config.js";
import { Runtime } from "../src/runtime.js";
import { createHttpServer } from "../src/transport/http.js";
import { resetMetrics } from "../src/transport/metrics.js";
import { Cipher } from "../src/hosted/cipher.js";
import { SessionStore } from "../src/hosted/sessions.js";
import { TenantRegistry } from "../src/hosted/tenants.js";
import type { Email } from "../src/hosted/email.js";
import { baseEnv, FakeImages, FakeLlm, FakeStt, FakeTts, FakeVideo, FakeWhatsApp, tmpDir } from "./fakes.js";

const PANEL = "https://wpp.exemplo.com.br";
const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
const servers: http.Server[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(r))));
});

async function start(extra: Record<string, string> = {}, googleFetch?: typeof fetch) {
  resetMetrics();
  const dir = tmpDir();
  const config = loadConfig(
    baseEnv(dir, {
      MODE: "hosted",
      MCP_TRANSPORT: "http",
      PUBLIC_URL: "https://mcp.exemplo.com.br",
      PROVISIONING_SECRET: "segredo-de-provisionamento-123",
      PANEL_URL: `${PANEL}/painel`,
      PANEL_SECRET: "p".repeat(40),
      // Igual à produção: o site também está no CORS genérico do /mcp.
      CORS_ORIGINS: PANEL,
      ...extra,
    }),
  );
  const wa = new FakeWhatsApp();
  const tts = new FakeTts();
  const rt = new Runtime(config, {
    wa,
    tts,
    stt: new FakeStt(),
    llm: new FakeLlm(),
    images: new FakeImages(),
    video: new FakeVideo(),
  });
  const mails: Email[] = [];
  Object.defineProperty(rt.provisioning!, "mailer", {
    value: { enabled: true, send: async (e: Email) => (mails.push(e), true) },
  });
  const server = createHttpServer(rt, { googleFetch });
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const t = await rt.tenants!.create(
    { nome: "Marina Souza", email: "Marina@Exemplo.com", telefone: "21988881234", assinaturaId: "sub_1" },
    "teste",
  );
  return { base, rt, wa, tts, mails, t };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = Record<string, any>;
const H = { "content-type": "application/json", "x-wvm-painel": "1", origin: PANEL };
const cookieOf = (r: Response) => /wvm_sessao=([^;]+)/.exec(r.headers.get("set-cookie") ?? "")?.[1];

async function entrar(base: string, mails: Email[]) {
  const a = await fetch(`${base}/api/painel/entrar`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ email: "marina@exemplo.com" }),
  });
  expect(a.status).toBe(200);
  const code = /(\d{6})/.exec(mails.at(-1)!.subject)![1]!;
  const b = await fetch(`${base}/api/painel/entrar/codigo`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({ email: "marina@exemplo.com", codigo: code }),
  });
  expect(b.status).toBe(200);
  return cookieOf(b)!;
}

describe("cifra e sessões", () => {
  it("cifra e decifra o link; recusa adulterado", () => {
    const c = new Cipher("x".repeat(40));
    const sealed = c.seal("wvm_abc");
    expect(sealed).not.toContain("wvm_abc");
    expect(c.open(sealed)).toBe("wvm_abc");
    expect(c.open(sealed.slice(0, -2) + "AA")).toBeUndefined();
    expect(new Cipher("y".repeat(40)).open(sealed)).toBeUndefined();
  });

  it("código de 6 dígitos: uso único, 5 tentativas, e-mail desconhecido não revela nada", async () => {
    const dir = tmpDir();
    const reg = new TenantRegistry(dir);
    const s = new SessionStore(dir, reg);
    const t = await reg.create({ email: "ana@ex.com" }, "teste");
    expect(await s.startLogin("ninguem@ex.com")).toEqual({ motivo: "desconhecido" });
    const r = await s.startLogin(" ANA@ex.com ");
    if ("motivo" in r) throw new Error("devia mandar");
    for (let i = 0; i < 4; i++)
      expect(await s.verifyCode("ana@ex.com", "000000" === r.code ? "111111" : "000000")).toBeUndefined();
    expect(await s.verifyCode("ana@ex.com", r.code)).toBe(t.id);
    expect(await s.verifyCode("ana@ex.com", r.code)).toBeUndefined();
    const r2 = await s.startLogin("ana@ex.com");
    if ("motivo" in r2) throw new Error("devia mandar");
    for (let i = 0; i < 5; i++) await s.verifyCode("ana@ex.com", r2.code === "123456" ? "654321" : "123456");
    expect(await s.verifyCode("ana@ex.com", r2.code)).toBeUndefined();
    const link = await s.useLink(r2.linkToken);
    expect(link?.tenantId).toBe(t.id);
    expect(await s.useLink(r2.linkToken)).toBeUndefined();
  });
});

describe("painel do cliente (HTTP)", () => {
  it("recusa escrita sem o cabeçalho do painel ou de outra origem", async () => {
    const { base } = await start();
    const semCab = await fetch(`${base}/api/painel/entrar`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(semCab.status).toBe(403);
    const outra = await fetch(`${base}/api/painel/entrar`, {
      method: "POST",
      headers: { ...H, origin: "https://mal.example" },
      body: "{}",
    });
    expect(outra.status).toBe(403);
    const pre = await fetch(`${base}/api/painel/eu`, { method: "OPTIONS", headers: { origin: PANEL } });
    expect(pre.headers.get("access-control-allow-origin")).toBe(PANEL);
    expect(pre.headers.get("access-control-allow-credentials")).toBe("true");
    expect((await fetch(`${base}/api/painel/eu`)).status).toBe(401);
  });

  it("entra por código, conecta o WhatsApp, ativa sozinho e mostra o link", async () => {
    const { base, rt, wa, mails, t } = await start();
    const unknown = await fetch(`${base}/api/painel/entrar`, {
      method: "POST",
      headers: H,
      body: JSON.stringify({ email: "x@y.com" }),
    });
    expect(unknown.status).toBe(200);
    expect(mails.length).toBe(0);
    const cookie = await entrar(base, mails);
    const C = { ...H, cookie: `wvm_sessao=${cookie}` };

    let eu = (await (await fetch(`${base}/api/painel/eu`, { headers: C })).json()) as J;
    expect(eu.cliente.nome).toBe("Marina Souza");
    expect(eu.whatsapp.estado).toBe("sem_instancia");
    expect(eu.conector.link).toBeNull();

    const qr = (await (
      await fetch(`${base}/api/painel/whatsapp/conectar`, { method: "POST", headers: C, body: "{}" })
    ).json()) as J;
    expect(qr.qr).toMatch(/^data:image\/png;base64,/);
    expect(wa.created).toContain(`wvm-${t.id}`);
    expect(wa.webhooks[0]!.url).toContain(`/webhook/whatsapp/${t.id}.`);

    wa.state = "conectado";
    const st = (await (await fetch(`${base}/api/painel/whatsapp/estado`, { headers: C })).json()) as J;
    expect(st).toMatchObject({ whatsapp: "conectado", estado: "ativo", ativou: true });
    expect(mails.some((m) => m.subject.includes("conectado"))).toBe(true);

    eu = (await (await fetch(`${base}/api/painel/eu`, { headers: C })).json()) as J;
    expect(eu.conector.link).toMatch(/^https:\/\/mcp\.exemplo\.com\.br\/mcp\/wvm_/);
    expect(eu.agenda.ics).toContain(`/agenda/${t.id}.`);
    const key = eu.conector.link.split("/mcp/")[1];
    expect((await rt.tenants!.findByToken(key))?.id).toBe(t.id);

    const novo = (await (
      await fetch(`${base}/api/painel/link/novo`, { method: "POST", headers: C, body: "{}" })
    ).json()) as J;
    expect(novo.link).not.toBe(eu.conector.link);
    expect(await rt.tenants!.findByToken(key)).toBeUndefined();

    const sair = await fetch(`${base}/api/painel/sair`, { method: "POST", headers: C, body: "{}" });
    expect(sair.status).toBe(200);
    expect((await fetch(`${base}/api/painel/eu`, { headers: C })).status).toBe(401);
  });

  it("clona a voz só com consentimento e testa a voz", async () => {
    const { base, wa, tts, mails } = await start();
    const C = { ...H, cookie: `wvm_sessao=${await entrar(base, mails)}` };
    await fetch(`${base}/api/painel/whatsapp/conectar`, { method: "POST", headers: C, body: "{}" });
    wa.state = "conectado";
    await fetch(`${base}/api/painel/whatsapp/estado`, { headers: C });
    const audio = randomBytes(60_000).toString("base64");
    const sem = await fetch(`${base}/api/painel/voz`, {
      method: "POST",
      headers: C,
      body: JSON.stringify({ audio, tipo: "audio/webm" }),
    });
    expect(sem.status).toBe(400);
    const ok = await fetch(`${base}/api/painel/voz`, {
      method: "POST",
      headers: C,
      body: JSON.stringify({ audio, tipo: "audio/webm;codecs=opus", consentimento: true }),
    });
    expect(ok.status).toBe(200);
    expect(tts.clones.length).toBe(1);
    const eu = (await (await fetch(`${base}/api/painel/eu`, { headers: C })).json()) as J;
    expect(eu.voz.clonada).toBe(true);
    const teste = await fetch(`${base}/api/painel/voz/teste`, {
      method: "POST",
      headers: C,
      body: JSON.stringify({ texto: "Oi, tudo bem?" }),
    });
    expect(teste.headers.get("content-type")).toBe("audio/mpeg");
    expect(tts.spoken.at(-1)!.text).toBe("Oi, tudo bem?");
  });

  it("autoriza o Claude com a sessão do painel, sem colar link", async () => {
    const { base, wa, mails } = await start();
    const cookie = await entrar(base, mails);
    const C = { ...H, cookie: `wvm_sessao=${cookie}` };
    await fetch(`${base}/api/painel/whatsapp/conectar`, { method: "POST", headers: C, body: "{}" });
    wa.state = "conectado";
    await fetch(`${base}/api/painel/whatsapp/estado`, { headers: C });

    const reg = (await (
      await fetch(`${base}/oauth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ client_name: "Claude", redirect_uris: [REDIRECT] }),
      })
    ).json()) as { client_id: string };
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const params = {
      response_type: "code",
      client_id: reg.client_id,
      redirect_uri: REDIRECT,
      state: "s1",
      code_challenge: challenge,
      code_challenge_method: "S256",
    };
    const page = await fetch(`${base}/oauth/authorize?${new URLSearchParams(params)}`, {
      headers: { cookie: `wvm_sessao=${cookie}` },
    });
    const html = await page.text();
    expect(html).toContain("Marina Souza");
    const csrf = /wvm_csrf=([^;]+)/.exec(page.headers.get("set-cookie") ?? "")![1]!;
    const post = await fetch(`${base}/oauth/authorize`, {
      method: "POST",
      redirect: "manual",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        cookie: `wvm_csrf=${csrf}; wvm_sessao=${cookie}`,
      },
      body: new URLSearchParams({ ...params, csrf, acao: "autorizar" }).toString(),
    });
    expect(post.status).toBe(302);
    const loc = new URL(post.headers.get("location")!);
    expect(loc.searchParams.get("state")).toBe("s1");
    const tok = (await (
      await fetch(`${base}/oauth/token`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: loc.searchParams.get("code")!,
          client_id: reg.client_id,
          redirect_uri: REDIRECT,
          code_verifier: verifier,
        }).toString(),
      })
    ).json()) as { access_token: string };
    expect(tok.access_token).toMatch(/^wvma_/);
  });

  it("autoriza o Claude pelo código do e-mail, na própria página", async () => {
    const { base, wa, mails, rt, t } = await start();
    await rt.provisioning!.prepareInstance(t.id);
    wa.state = "conectado";
    await rt.provisioning!.syncConnection(t.id);
    const reg = (await (
      await fetch(`${base}/oauth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ client_name: "Claude", redirect_uris: [REDIRECT] }),
      })
    ).json()) as { client_id: string };
    const params = {
      response_type: "code",
      client_id: reg.client_id,
      redirect_uri: REDIRECT,
      state: "s2",
      code_challenge: "a".repeat(43),
      code_challenge_method: "S256",
    };
    const page = await fetch(`${base}/oauth/authorize?${new URLSearchParams(params)}`);
    expect(await page.text()).toContain("Receber código");
    let csrf = /wvm_csrf=([^;]+)/.exec(page.headers.get("set-cookie") ?? "")![1]!;
    const pedir = await fetch(`${base}/oauth/authorize`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: `wvm_csrf=${csrf}` },
      body: new URLSearchParams({ ...params, csrf, acao: "codigo", email: "marina@exemplo.com" }).toString(),
    });
    expect(await pedir.text()).toContain("Confira o seu e-mail");
    csrf = /wvm_csrf=([^;]+)/.exec(pedir.headers.get("set-cookie") ?? "")![1]!;
    const code = /(\d{6})/.exec(mails.at(-1)!.subject)![1]!;
    const conf = await fetch(`${base}/oauth/authorize`, {
      method: "POST",
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded", cookie: `wvm_csrf=${csrf}` },
      body: new URLSearchParams({
        ...params,
        csrf,
        acao: "confirmar",
        email: "marina@exemplo.com",
        codigo: code,
      }).toString(),
    });
    expect(conf.status).toBe(302);
    expect(new URL(conf.headers.get("location")!).searchParams.get("code")).toBeTruthy();
    expect(conf.headers.get("set-cookie")).toContain("wvm_sessao=");
  });
});

describe("entrar com Google", () => {
  const G = { GOOGLE_CLIENT_ID: "cid.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "gsecret" };
  const jwt = (p: Record<string, unknown>) => `e30.${Buffer.from(JSON.stringify(p)).toString("base64url")}.assinatura`;
  const googleOk =
    (email: string, extra: Record<string, unknown> = {}): typeof fetch =>
    async () =>
      new Response(
        JSON.stringify({
          id_token: jwt({
            iss: "https://accounts.google.com",
            aud: G.GOOGLE_CLIENT_ID,
            exp: Math.floor(Date.now() / 1000) + 300,
            email,
            email_verified: true,
            ...extra,
          }),
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );

  async function inicio(base: string, volta?: string) {
    const q = volta ? `?volta=${encodeURIComponent(volta)}` : "";
    const r = await fetch(`${base}/api/painel/google/inicio${q}`, { redirect: "manual" });
    expect(r.status).toBe(302);
    const loc = new URL(r.headers.get("location")!);
    expect(loc.origin).toBe("https://accounts.google.com");
    expect(loc.searchParams.get("scope")).toBe("openid email");
    const cookie = /wvm_google=([^;]+)/.exec(r.headers.get("set-cookie") ?? "")![1]!;
    return { state: loc.searchParams.get("state")!, cookie };
  }

  it("desligado sem credencial: opções dizem não e o início dá 404", async () => {
    const { base } = await start();
    expect(((await (await fetch(`${base}/api/painel/entrar/opcoes`)).json()) as J).google).toBe(false);
    expect((await fetch(`${base}/api/painel/google/inicio`, { redirect: "manual" })).status).toBe(404);
  });

  it("entra no painel com o e-mail da assinatura", async () => {
    const { base } = await start(G, googleOk("marina@exemplo.com"));
    expect(((await (await fetch(`${base}/api/painel/entrar/opcoes`)).json()) as J).google).toBe(true);
    const { state, cookie } = await inicio(base);
    const r = await fetch(`${base}/api/painel/google/retorno?state=${state}&code=abc`, {
      redirect: "manual",
      headers: { cookie: `wvm_google=${cookie}` },
    });
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe(`${PANEL}/painel`);
    const sess = cookieOf(r)!;
    const eu = await fetch(`${base}/api/painel/eu`, { headers: { cookie: `wvm_sessao=${sess}` } });
    expect(eu.status).toBe(200);
  });

  it("recusa state trocado, e-mail sem assinatura e e-mail não verificado", async () => {
    const { base } = await start(G, googleOk("outra@pessoa.com"));
    const { state, cookie } = await inicio(base);
    const ruim = await fetch(`${base}/api/painel/google/retorno?state=outro&code=abc`, {
      redirect: "manual",
      headers: { cookie: `wvm_google=${cookie}` },
    });
    expect(ruim.headers.get("location")).toContain("erro=google_erro");
    expect(cookieOf(ruim)).toBeUndefined();
    const sem = await fetch(`${base}/api/painel/google/retorno?state=${state}&code=abc`, {
      redirect: "manual",
      headers: { cookie: `wvm_google=${cookie}` },
    });
    expect(sem.headers.get("location")).toContain("erro=google_sem_assinatura");
    expect(cookieOf(sem)).toBeUndefined();

    const b = await start(G, googleOk("marina@exemplo.com", { email_verified: false }));
    const x = await inicio(b.base);
    const nv = await fetch(`${b.base}/api/painel/google/retorno?state=${x.state}&code=abc`, {
      redirect: "manual",
      headers: { cookie: `wvm_google=${x.cookie}` },
    });
    expect(nv.headers.get("location")).toContain("erro=google_erro");
    expect(cookieOf(nv)).toBeUndefined();
  });

  it("na autorização do Claude: botão do Google e volta para a mesma página já logado", async () => {
    const { base } = await start(G, googleOk("marina@exemplo.com"));
    const reg = await fetch(`${base}/oauth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client_name: "Claude", redirect_uris: [REDIRECT] }),
    });
    const { client_id } = (await reg.json()) as J;
    const verifier = randomBytes(32).toString("base64url");
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    const q = new URLSearchParams({
      response_type: "code",
      client_id,
      redirect_uri: REDIRECT,
      code_challenge: challenge,
      code_challenge_method: "S256",
      state: "xyz",
    });
    const page = await (await fetch(`${base}/oauth/authorize?${q}`)).text();
    const href = /<a class="google" href="([^"]+)"/.exec(page)![1]!.replace(/&amp;/g, "&");
    const volta = new URL(href).searchParams.get("volta")!;
    expect(volta.startsWith("/oauth/authorize?")).toBe(true);
    const { state, cookie } = await inicio(base, volta);
    const r = await fetch(`${base}/api/painel/google/retorno?state=${state}&code=abc`, {
      redirect: "manual",
      headers: { cookie: `wvm_google=${cookie}` },
    });
    const loc = r.headers.get("location")!;
    expect(loc.startsWith("https://mcp.exemplo.com.br/oauth/authorize?")).toBe(true);
    const sess = cookieOf(r)!;
    const logged = await (
      await fetch(`${base}${loc.replace("https://mcp.exemplo.com.br", "")}`, {
        headers: { cookie: `wvm_sessao=${sess}` },
      })
    ).text();
    expect(logged).toContain("Marina");
  });

  it("não volta para endereço de fora", async () => {
    const { base } = await start(G, googleOk("marina@exemplo.com"));
    const { state, cookie } = await inicio(base, "https://malicioso.com/oauth/authorize?x=1");
    const r = await fetch(`${base}/api/painel/google/retorno?state=${state}&code=abc`, {
      redirect: "manual",
      headers: { cookie: `wvm_google=${cookie}` },
    });
    expect(r.headers.get("location")).toBe(`${PANEL}/painel`);
  });
});
