import { afterEach, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type http from "node:http";
import { loadConfig } from "../src/config.js";
import { Runtime } from "../src/runtime.js";
import { createHttpServer, safeEqual } from "../src/transport/http.js";
import { signBody } from "../src/hosted/provisioning.js";
import { resetMetrics } from "../src/transport/metrics.js";
import { baseEnv, FakeImages, FakeLlm, FakeStt, FakeTts, FakeVideo, FakeWhatsApp, tmpDir } from "./fakes.js";

const TOKEN = "t".repeat(40);
const servers: http.Server[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise((r) => s.close(r))));
});

async function start(extra: Record<string, string> = {}) {
  resetMetrics();
  const dir = tmpDir();
  const config = loadConfig(
    baseEnv(dir, {
      MCP_TRANSPORT: "http",
      MCP_AUTH_TOKEN: TOKEN,
      WEBHOOK_SECRET: "gancho-secreto-123456",
      WHATSAPP_NUMBERS: '[{"apelido":"pessoal","instancia":"pessoal"}]',
      OPENROUTER_API_KEY: "x",
      ...extra,
    }),
  );
  const wa = new FakeWhatsApp();
  const llm = new FakeLlm();
  const rt = new Runtime(
    config,
    { wa, tts: new FakeTts(), stt: new FakeStt(), llm, images: new FakeImages(), video: new FakeVideo() },
    { sleep: async () => {} },
  );
  const server = createHttpServer(rt);
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, rt, wa, llm, config };
}

const rpc = (method: string, params: unknown = {}) => JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
const mcpHeaders = { "content-type": "application/json", accept: "application/json, text/event-stream" };

describe("transporte HTTP", () => {
  it("healthz, raiz, 404 e métricas", async () => {
    const { base } = await start({ METRICS_TOKEN: "m".repeat(20) });
    expect(await (await fetch(`${base}/healthz`)).json()).toMatchObject({ ok: true, modo: "local" });
    expect((await fetch(`${base}/`)).status).toBe(200);
    expect((await fetch(`${base}/nada`)).status).toBe(404);
    expect((await fetch(`${base}/metrics`)).status).toBe(401);
    const m = await fetch(`${base}/metrics`, { headers: { authorization: `Bearer ${"m".repeat(20)}` } });
    expect(await m.text()).toContain("wvm_http_requests_total");
  });

  it("MCP exige token e lista ferramentas", async () => {
    const { base } = await start();
    expect((await fetch(`${base}/mcp`, { method: "POST", headers: mcpHeaders, body: rpc("tools/list") })).status).toBe(
      401,
    );
    expect(
      (
        await fetch(`${base}/mcp`, {
          method: "POST",
          headers: { ...mcpHeaders, authorization: "Bearer errado" },
          body: rpc("tools/list"),
        })
      ).status,
    ).toBe(401);
    expect((await fetch(`${base}/mcp`, { headers: { authorization: `Bearer ${TOKEN}` } })).status).toBe(405);
    const init = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { ...mcpHeaders, authorization: `Bearer ${TOKEN}` },
      body: rpc("initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "t", version: "1" },
      }),
    });
    const ij = (await init.json()) as { result: { instructions: string; serverInfo: { name: string } } };
    expect(ij.result.instructions).toContain("WhatsApp");
    const r = await fetch(`${base}/mcp/${TOKEN}`, {
      method: "POST",
      headers: { ...mcpHeaders, "mcp-protocol-version": "2025-06-18" },
      body: rpc("tools/list"),
    });
    expect(r.status).toBe(200);
    const j = (await r.json()) as { result: { tools: { name: string }[] } };
    expect(j.result.tools.length).toBe(38);
    const bad = await fetch(`${base}/mcp/${TOKEN}`, { method: "POST", headers: mcpHeaders, body: "{" });
    expect(bad.status).toBe(400);
  });

  it("recusa corpo grande demais", async () => {
    const { base } = await start({ MAX_BODY_BYTES: "10000" });
    const r = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { ...mcpHeaders, authorization: `Bearer ${TOKEN}` },
      body: "x".repeat(20000),
    });
    expect(r.status).toBe(413);
  });

  it("CORS só para origens liberadas", async () => {
    const { base } = await start({ CORS_ORIGINS: "https://app.exemplo.com" });
    const ok = await fetch(`${base}/mcp`, { method: "OPTIONS", headers: { origin: "https://app.exemplo.com" } });
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-origin")).toBe("https://app.exemplo.com");
    const no = await fetch(`${base}/healthz`, { headers: { origin: "https://malicioso.com" } });
    expect(no.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("webhook do WhatsApp aciona o atendente", async () => {
    const { base, rt, wa } = await start();
    await rt.localContext().attendant.configure({ modo: "rascunho" });
    expect((await fetch(`${base}/webhook/whatsapp/errado`, { method: "POST", body: "{}" })).status).toBe(404);
    const body = {
      event: "messages.upsert",
      instance: "pessoal",
      data: {
        key: { remoteJid: "5511944445555@s.whatsapp.net", fromMe: false, id: "XYZ" },
        pushName: "Carla",
        message: { conversation: "Oi, qual o preço?" },
        messageType: "conversation",
        messageTimestamp: 1_765_700_000,
      },
    };
    const r = await fetch(`${base}/webhook/whatsapp/gancho-secreto-123456/messages-upsert`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(await r.json()).toMatchObject({ ok: true, recebidas: 1 });
    for (let i = 0; i < 50 && !wa.sent.length; i++) await new Promise((res) => setTimeout(res, 10));
    expect(wa.sent[0]!.text).toContain("Carla");
  });

  it("feed ICS só com o segredo certo", async () => {
    const { base, rt } = await start();
    const ctx = rt.localContext();
    await ctx.agenda.create({
      titulo: "Dentista",
      inicio: "2026-12-20T13:00:00.000Z",
      fim: "2026-12-20T14:00:00.000Z",
      lembretesMinutos: [],
    });
    const secret = await ctx.agenda.icsSecret();
    const r = await fetch(`${base}/agenda/local.${secret}.ics`);
    expect(r.headers.get("content-type")).toContain("text/calendar");
    expect(await r.text()).toContain("SUMMARY:Dentista");
    expect((await fetch(`${base}/agenda/local.errado.ics`)).status).toBe(404);
    expect((await fetch(`${base}/agenda/semponto.ics`)).status).toBe(404);
  });

  it("provisionamento no modo hospedado: assinatura e token por URL", async () => {
    const dir = tmpDir();
    const config = loadConfig(
      baseEnv(dir, {
        MODE: "hosted",
        MCP_TRANSPORT: "http",
        PUBLIC_URL: "https://mcp.ex.com",
        PROVISIONING_SECRET: "segredo-1234567890",
      }),
    );
    const wa = new FakeWhatsApp();
    const rt = new Runtime(config, {
      wa,
      tts: new FakeTts(),
      stt: new FakeStt(),
      llm: new FakeLlm(),
      images: new FakeImages(),
      video: new FakeVideo(),
    });
    const server = createHttpServer(rt);
    servers.push(server);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const evt = JSON.stringify({
      versao: 1,
      id: "e1",
      evento: "PAYMENT_CONFIRMED",
      acao: "ativar",
      cliente: { asaasId: "c1", nome: "Lia", telefone: "11955554444" },
      assinatura: { id: "s1", valor: 49.9 },
    });
    expect(
      (
        await fetch(`${base}/provisionamento/webhook`, {
          method: "POST",
          body: evt,
          headers: { "x-wvm-signature": "t=1,v1=" + "0".repeat(64) },
        })
      ).status,
    ).toBe(401);
    const ok = await fetch(`${base}/provisionamento/webhook`, {
      method: "POST",
      body: evt,
      headers: { "x-wvm-signature": signBody(evt, "segredo-1234567890") },
    });
    const j = (await ok.json()) as { cliente: string; estado: string };
    expect(j.estado).toBe("aguardando_instancia");
    const badJson = "{}";
    expect(
      (
        await fetch(`${base}/provisionamento/webhook`, {
          method: "POST",
          body: badJson,
          headers: { "x-wvm-signature": signBody(badJson, "segredo-1234567890") },
        })
      ).status,
    ).toBe(400);
    await rt.provisioning!.createInstance(j.cliente);
    const { token } = await rt.provisioning!.activate(j.cliente);
    const list = await fetch(`${base}/mcp/${token}`, { method: "POST", headers: mcpHeaders, body: rpc("tools/list") });
    expect(list.status).toBe(200);
    await rt.tenants!.transition(j.cliente, "suspenso", "teste");
    const sus = await fetch(`${base}/mcp/${token}`, { method: "POST", headers: mcpHeaders, body: rpc("tools/list") });
    expect(sus.status).toBe(403);
    expect(((await sus.json()) as { error: { message: string } }).error.message).toMatch(/suspens|pagamento/i);
    expect(
      (await fetch(`${base}/mcp/wvm_nada`, { method: "POST", headers: mcpHeaders, body: rpc("tools/list") })).status,
    ).toBe(401);
  });

  it("aceita o evento assinado exatamente como a landing envia", async () => {
    const dir = tmpDir();
    const secret = "segredo-compartilhado-123";
    const config = loadConfig(
      baseEnv(dir, {
        MODE: "hosted",
        MCP_TRANSPORT: "http",
        PUBLIC_URL: "https://mcp.ex.com",
        PROVISIONING_SECRET: secret,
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
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/provisionamento/webhook`;
    const landingDir = new URL("../landing/api/_lib/", import.meta.url).href;
    const webhook = (await import(landingDir + "webhook.js")) as {
      processarEvento: (e: unknown, d: unknown) => Promise<{ corpo: { provisionamento?: string } }>;
    };
    const prov = (await import(landingDir + "provisionamento.js")) as {
      enviarProvisionamento: (e: unknown, c: unknown) => Promise<{ enviado: boolean }>;
    };
    const store = (await import(landingDir + "armazenamento.js")) as { criarArmazenamentoMemoria: () => unknown };
    const asaasEvent = {
      id: "evt_landing_1",
      event: "PAYMENT_CONFIRMED",
      dateCreated: "2026-12-12 10:00:00",
      payment: {
        id: "pay_1",
        customer: "cus_9",
        subscription: "sub_9",
        value: 49.9,
        status: "CONFIRMED",
        dueDate: "2026-12-12",
        invoiceUrl: "https://www.asaas.com/i/1",
      },
    };
    const r = await webhook.processarEvento(asaasEvent, {
      armazenamento: store.criarArmazenamentoMemoria(),
      processarTodos: true,
      enriquecer: async () => ({ nome: "Rui", email: "r@ex.com", telefone: "11966665555" }),
      enviar: (evento: unknown) =>
        prov.enviarProvisionamento(evento, {
          provisionamentoUrl: url,
          provisionamentoSegredo: secret,
          provisionamentoTimeoutMs: 5000,
        }),
      log: { warn() {} },
    });
    expect(r.corpo.provisionamento).toBe("enviado");
    const [t] = await rt.tenants!.list();
    expect(t).toMatchObject({
      nome: "Rui",
      telefone: "5511966665555",
      assinaturaId: "sub_9",
      estado: "aguardando_instancia",
    });
  });

  it("comparação de segredos em tempo constante", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });
});
