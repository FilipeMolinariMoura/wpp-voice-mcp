import { afterEach, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type http from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { loadConfig } from "../src/config.js";
import { Runtime } from "../src/runtime.js";
import { createHttpServer } from "../src/transport/http.js";
import { extractKey, validRedirectUri } from "../src/transport/oauth.js";
import { resetMetrics } from "../src/transport/metrics.js";
import { baseEnv, FakeImages, FakeLlm, FakeStt, FakeTts, FakeVideo, FakeWhatsApp, tmpDir } from "./fakes.js";

const TOKEN = "t".repeat(40);
const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
const servers: http.Server[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(r))));
});

async function start(extra: Record<string, string> = {}) {
  resetMetrics();
  const config = loadConfig(
    baseEnv(tmpDir(), {
      MCP_TRANSPORT: "http",
      MCP_AUTH_TOKEN: TOKEN,
      WHATSAPP_NUMBERS: '[{"apelido":"pessoal","instancia":"pessoal"}]',
      ...extra,
    }),
  );
  const rt = new Runtime(config, {
    wa: new FakeWhatsApp(),
    tts: new FakeTts(),
    stt: new FakeStt(),
    llm: new FakeLlm(),
    images: new FakeImages(),
    video: new FakeVideo(),
  });
  const server = createHttpServer(rt);
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, rt };
}

const mcpHeaders = { "content-type": "application/json", accept: "application/json, text/event-stream" };
const listTools = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
const form = (o: Record<string, string>) => new URLSearchParams(o).toString();
const formHeaders = { "content-type": "application/x-www-form-urlencoded" };

function pkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

/** Faz o caminho que o Claude faz: registra, abre a página, cola a chave, troca o código. */
async function login(base: string, key: string) {
  const reg = await fetch(`${base}/oauth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ client_name: "Claude", redirect_uris: [REDIRECT] }),
  });
  expect(reg.status).toBe(201);
  const { client_id } = (await reg.json()) as { client_id: string };
  const { verifier, challenge } = pkce();
  const params = {
    response_type: "code",
    client_id,
    redirect_uri: REDIRECT,
    state: "xyz",
    code_challenge: challenge,
    code_challenge_method: "S256",
  };
  const pageRes = await fetch(`${base}/oauth/authorize?${form(params)}`);
  expect(pageRes.status).toBe(200);
  const html = await pageRes.text();
  expect(html).toContain("Conectar seu WhatsApp");
  expect(html).not.toMatch(/uazapi|evolution/i);
  // O navegador aplica form-action ao redirecionamento depois do POST: a origem do cliente precisa estar liberada.
  expect(pageRes.headers.get("content-security-policy")).toContain(`form-action 'self' ${new URL(REDIRECT).origin}`);
  const csrf = /wvm_csrf=([^;]+)/.exec(pageRes.headers.get("set-cookie") ?? "")![1]!;
  const post = await fetch(`${base}/oauth/authorize`, {
    method: "POST",
    redirect: "manual",
    headers: { ...formHeaders, cookie: `wvm_csrf=${csrf}` },
    body: form({ ...params, csrf, chave: key, acao: "autorizar" }),
  });
  return { post, client_id, verifier, params, csrf };
}

async function exchange(base: string, client_id: string, code: string, verifier: string) {
  return fetch(`${base}/oauth/token`, {
    method: "POST",
    headers: formHeaders,
    body: form({ grant_type: "authorization_code", client_id, code, redirect_uri: REDIRECT, code_verifier: verifier }),
  });
}

describe("OAuth do conector", () => {
  it("publica os metadados e aponta o 401 do /mcp para eles", async () => {
    const { base } = await start({ PUBLIC_URL: "https://mcp.ex.com" });
    const pr = (await (await fetch(`${base}/.well-known/oauth-protected-resource`)).json()) as Record<string, unknown>;
    expect(pr).toMatchObject({ resource: "https://mcp.ex.com/mcp", authorization_servers: ["https://mcp.ex.com"] });
    expect((await fetch(`${base}/.well-known/oauth-protected-resource/mcp`)).status).toBe(200);
    const as = (await (await fetch(`${base}/.well-known/oauth-authorization-server`)).json()) as Record<
      string,
      unknown
    >;
    expect(as).toMatchObject({
      issuer: "https://mcp.ex.com",
      token_endpoint: "https://mcp.ex.com/oauth/token",
      code_challenge_methods_supported: ["S256"],
    });
    const r = await fetch(`${base}/mcp`, { method: "POST", headers: mcpHeaders, body: listTools });
    expect(r.status).toBe(401);
    expect(r.headers.get("www-authenticate")).toBe(
      'Bearer resource_metadata="https://mcp.ex.com/.well-known/oauth-protected-resource"',
    );
    // O link pessoal antigo não ganha o cabeçalho, e continua funcionando.
    expect(
      (
        await fetch(`${base}/mcp/errado-errado-errado`, { method: "POST", headers: mcpHeaders, body: listTools })
      ).headers.get("www-authenticate"),
    ).toBeNull();
    expect((await fetch(`${base}/mcp/${TOKEN}`, { method: "POST", headers: mcpHeaders, body: listTools })).status).toBe(
      200,
    );
  });

  it("edição essencial: metadados próprios e o mesmo login dá acesso a /essencial/mcp", async () => {
    const { base } = await start({ PUBLIC_URL: "https://mcp.ex.com" });
    const pr = (await (await fetch(`${base}/.well-known/oauth-protected-resource/essencial/mcp`)).json()) as Record<
      string,
      unknown
    >;
    expect(pr).toMatchObject({
      resource: "https://mcp.ex.com/essencial/mcp",
      authorization_servers: ["https://mcp.ex.com"],
    });
    const r = await fetch(`${base}/essencial/mcp`, { method: "POST", headers: mcpHeaders, body: listTools });
    expect(r.status).toBe(401);
    expect(r.headers.get("www-authenticate")).toBe(
      'Bearer resource_metadata="https://mcp.ex.com/.well-known/oauth-protected-resource/essencial/mcp"',
    );
    const page = await (
      await fetch(
        `${base}/oauth/authorize?${form({ response_type: "code", client_id: ((await (await fetch(`${base}/oauth/register`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ client_name: "Claude", redirect_uris: [REDIRECT] }) })).json()) as { client_id: string }).client_id, redirect_uri: REDIRECT, state: "s", code_challenge: pkce().challenge, code_challenge_method: "S256", resource: "https://mcp.ex.com/essencial/mcp" })}`,
      )
    ).text();
    expect(page).toContain("WhatsApp Inbox Assistant");
    expect(page).toContain("Nunca envia nada");
    expect(page).not.toContain("áudios com a sua voz");
    const { post, client_id, verifier } = await login(base, TOKEN);
    const code = new URL(post.headers.get("location")!).searchParams.get("code")!;
    const t = (await (await exchange(base, client_id, code, verifier)).json()) as { access_token: string };
    const ok = await fetch(`${base}/essencial/mcp`, {
      method: "POST",
      headers: { ...mcpHeaders, authorization: `Bearer ${t.access_token}` },
      body: listTools,
    });
    expect(ok.status).toBe(200);
    const body = JSON.stringify(await ok.json());
    expect(body).toContain("preparar_resposta");
    expect(body).not.toContain("enviar_texto");
    const full = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { ...mcpHeaders, authorization: `Bearer ${t.access_token}` },
      body: listTools,
    });
    expect(JSON.stringify(await full.json())).toContain("enviar_texto");
  });

  it("modo local: login completo, uso no /mcp e renovação com rotação", async () => {
    const { base } = await start();
    const { post, client_id, verifier } = await login(base, `https://meu.servidor/mcp/${TOKEN}`);
    expect(post.status).toBe(302);
    const loc = new URL(post.headers.get("location")!);
    expect(loc.origin + loc.pathname).toBe(REDIRECT);
    expect(loc.searchParams.get("state")).toBe("xyz");
    const code = loc.searchParams.get("code")!;

    expect((await exchange(base, client_id, code, "verificador-errado-".repeat(3))).status).toBe(400);
    // O código é de uso único: a tentativa errada já o queimou.
    expect((await exchange(base, client_id, code, verifier)).status).toBe(400);

    const again = await login(base, TOKEN);
    const code2 = new URL(again.post.headers.get("location")!).searchParams.get("code")!;
    const tok = await exchange(base, again.client_id, code2, again.verifier);
    expect(tok.status).toBe(200);
    const t = (await tok.json()) as { access_token: string; refresh_token: string; expires_in: number };
    expect(t.expires_in).toBe(3600);

    const ok = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { ...mcpHeaders, authorization: `Bearer ${t.access_token}` },
      body: listTools,
    });
    expect(ok.status).toBe(200);
    expect(JSON.stringify(await ok.json())).toContain("tools");

    const ref = await fetch(`${base}/oauth/token`, {
      method: "POST",
      headers: formHeaders,
      body: form({ grant_type: "refresh_token", client_id: again.client_id, refresh_token: t.refresh_token }),
    });
    expect(ref.status).toBe(200);
    const reuse = await fetch(`${base}/oauth/token`, {
      method: "POST",
      headers: formHeaders,
      body: form({ grant_type: "refresh_token", client_id: again.client_id, refresh_token: t.refresh_token }),
    });
    expect(reuse.status).toBe(400);
    void client_id;
  });

  it("recusa chave errada, CSRF ausente, redirect desconhecido e PKCE fraco", async () => {
    const { base } = await start();
    const bad = await login(base, "chave-que-nao-existe-123456");
    expect(bad.post.status).toBe(401);
    expect(await bad.post.text()).toContain("não confere");

    const noCsrf = await fetch(`${base}/oauth/authorize`, {
      method: "POST",
      redirect: "manual",
      headers: formHeaders,
      body: form({ ...bad.params, chave: TOKEN }),
    });
    expect(noCsrf.status).toBe(400);

    const evil = await fetch(
      `${base}/oauth/authorize?${form({ ...bad.params, redirect_uri: "https://malicioso.ex/cb" })}`,
      { redirect: "manual" },
    );
    expect(evil.status).toBe(400);

    const plain = await fetch(`${base}/oauth/authorize?${form({ ...bad.params, code_challenge_method: "plain" })}`, {
      redirect: "manual",
    });
    expect(plain.status).toBe(302);
    expect(new URL(plain.headers.get("location")!).searchParams.get("error")).toBe("invalid_request");

    const cancel = await fetch(`${base}/oauth/authorize`, {
      method: "POST",
      redirect: "manual",
      headers: { ...formHeaders, cookie: `wvm_csrf=${bad.csrf}` },
      body: form({ ...bad.params, csrf: bad.csrf, acao: "cancelar" }),
    });
    expect(new URL(cancel.headers.get("location")!).searchParams.get("error")).toBe("access_denied");

    const reg = await fetch(`${base}/oauth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ redirect_uris: ["http://site.ex/cb"] }),
    });
    expect(reg.status).toBe(400);
  });

  it("modo hospedado: trocar a chave do cliente derruba a autorização", async () => {
    const { base, rt } = await start({ MODE: "hosted", PUBLIC_URL: "https://mcp.ex.com" });
    const t = await rt.tenants!.create({ nome: "Ana", telefone: "5511911112222" }, "t");
    await rt.tenants!.transition(t.id, "aguardando_instancia", "t");
    await rt.provisioning!.createInstance(t.id);
    const { url } = await rt.provisioning!.activate(t.id);
    const r = await login(base, url);
    expect(r.post.status).toBe(302);
    const code = new URL(r.post.headers.get("location")!).searchParams.get("code")!;
    const tok = (await (await exchange(base, r.client_id, code, r.verifier)).json()) as { access_token: string };
    const call = () =>
      fetch(`${base}/mcp`, {
        method: "POST",
        headers: { ...mcpHeaders, authorization: `Bearer ${tok.access_token}` },
        body: listTools,
      });
    expect((await call()).status).toBe(200);
    await rt.tenants!.issueToken(t.id);
    expect((await call()).status).toBe(401);
  });

  it("validações auxiliares", () => {
    expect(validRedirectUri("https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(validRedirectUri("http://localhost:6274/cb")).toBe(true);
    expect(validRedirectUri("http://exemplo.com/cb")).toBe(false);
    expect(validRedirectUri("javascript:alert(1)")).toBe(false);
    expect(extractKey(`  https://mcp.ex.com/mcp/${TOKEN}  `)).toBe(TOKEN);
    expect(extractKey("curta")).toBeUndefined();
  });
});
