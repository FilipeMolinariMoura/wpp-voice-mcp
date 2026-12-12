import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../src/config.js";
import { TenantRegistry } from "../src/hosted/tenants.js";
import { ProvisioningService, signBody, verifySignature } from "../src/hosted/provisioning.js";
import { boasVindas, cobrancaAtraso, conectorPronto } from "../src/hosted/templates.js";
import { runAdmin } from "../src/admin/cli.js";
import { Runtime } from "../src/runtime.js";
import { baseEnv, FakeImages, FakeLlm, FakeStt, FakeTts, FakeVideo, FakeWhatsApp, OWNER, tmpDir } from "./fakes.js";

const SECRET = "segredo-de-provisionamento-123";
function hostedEnv(dir: string, extra: Record<string, string> = {}) {
  return baseEnv(dir, {
    MODE: "hosted",
    MCP_TRANSPORT: "http",
    PUBLIC_URL: "https://mcp.exemplo.com.br",
    PROVISIONING_SECRET: SECRET,
    ADMIN_INSTANCE: "admin",
    ...extra,
  });
}
function event(acao: "ativar" | "atrasar" | "desativar", id: string) {
  return {
    versao: 1,
    id,
    evento: acao === "ativar" ? "PAYMENT_CONFIRMED" : acao === "atrasar" ? "PAYMENT_OVERDUE" : "SUBSCRIPTION_DELETED",
    acao,
    status: "x",
    cliente: { asaasId: "cus_1", nome: "Marina Rocha", email: "m@ex.com", telefone: "(21) 98888-1234" },
    assinatura: { id: "sub_1", valor: 49.9 },
    pagamento: { invoiceUrl: "https://fatura.exemplo/1" },
  };
}

describe("assinatura da landing", () => {
  it("aceita a assinatura certa e recusa adulterada, velha ou ausente", () => {
    const body = JSON.stringify({ a: 1 });
    const now = 1_800_000_000;
    const sig = signBody(body, SECRET, now);
    expect(verifySignature(body, sig, SECRET, now)).toBe(true);
    expect(verifySignature(body + " ", sig, SECRET, now)).toBe(false);
    expect(verifySignature(body, sig, "outro", now)).toBe(false);
    expect(verifySignature(body, sig, SECRET, now + 301)).toBe(false);
    expect(verifySignature(body, undefined, SECRET, now)).toBe(false);
    expect(verifySignature(body, "t=1,v1=zz", SECRET, now)).toBe(false);
  });
});

describe("clientes e provisionamento", () => {
  it("token só funciona com hash e estado controla transições", async () => {
    const reg = new TenantRegistry(tmpDir());
    const t = await reg.create({ nome: "Ana", telefone: "5511911112222" }, "teste");
    expect(t.estado).toBe("pago");
    await expect(reg.transition(t.id, "ativo", "pular")).rejects.toThrow();
    await reg.transition(t.id, "aguardando_instancia", "ok");
    const token = await reg.issueToken(t.id);
    expect(token).toMatch(/^wvm_/);
    const saved = await reg.get(t.id);
    expect(JSON.stringify(saved)).not.toContain(token);
    expect((await reg.findByToken(token))?.id).toBe(t.id);
    expect(await reg.findByToken(token + "x")).toBeUndefined();
    expect((await reg.findByWebhookSecret(t.id, saved.webhookSegredo))?.id).toBe(t.id);
    expect(await reg.findByWebhookSecret(t.id, "errado")).toBeUndefined();
    expect(saved.historico.length).toBeGreaterThan(1);
  });

  it("ciclo completo: pagamento, instância, pareamento, ativação, atraso, volta e cancelamento", async () => {
    const dir = tmpDir();
    const config = loadConfig(hostedEnv(dir));
    const wa = new FakeWhatsApp();
    const reg = new TenantRegistry(dir);
    const prov = new ProvisioningService(config, reg, wa);
    const r1 = await prov.handleEvent(event("ativar", "evt_1"));
    expect(r1.estado).toBe("aguardando_instancia");
    expect(wa.sent[0]).toMatchObject({ inst: "admin", to: OWNER });
    expect(wa.sent[0]!.text).toContain("criar-instancia");
    expect((await prov.handleEvent(event("ativar", "evt_1"))).ignorado).toBe("evento repetido");
    const id = r1.cliente!;
    const inst = await prov.createInstance(id);
    expect(inst.codigo).toBe("ABCD-1234");
    expect(inst.mensagem).toContain("ABCD-1234");
    expect(wa.webhooks[0]!.url).toMatch(new RegExp(`^https://mcp.exemplo.com.br/webhook/whatsapp/${id}\\.`));
    const act = await prov.activate(id);
    expect(act.url).toBe(`https://mcp.exemplo.com.br/mcp/${act.token}`);
    expect(act.mensagem).toContain(act.url);
    expect((await prov.handleEvent(event("atrasar", "evt_2"))).estado).toBe("suspenso");
    expect((await prov.handleEvent(event("ativar", "evt_3"))).estado).toBe("ativo");
    expect((await prov.handleEvent(event("desativar", "evt_4"))).estado).toBe("desativado");
    expect(
      (
        await prov.handleEvent({
          ...event("atrasar", "evt_5"),
          assinatura: { id: "sub_x" },
          cliente: { asaasId: "cus_x" },
        })
      ).ignorado,
    ).toBe("cliente desconhecido");
  });

  it("AUTO_PROVISION cria instância, manda boas-vindas e ativa quem conectou", async () => {
    const dir = tmpDir();
    const config = loadConfig(hostedEnv(dir, { AUTO_PROVISION: "true" }));
    const wa = new FakeWhatsApp();
    const prov = new ProvisioningService(config, new TenantRegistry(dir), wa);
    wa.state = "conectando";
    const r = await prov.handleEvent(event("ativar", "e1"));
    expect(r.estado).toBe("aguardando_conexao");
    expect(wa.sent.some((s) => s.to === "5521988881234" && s.text?.includes("ABCD-1234"))).toBe(true);
    expect(await prov.checkPendingConnections()).toBe(0);
    wa.state = "conectado";
    expect(await prov.checkPendingConnections()).toBe(1);
    expect(wa.sent.some((s) => s.to === "5521988881234" && s.text?.includes("/mcp/wvm_"))).toBe(true);
  });

  it("modelos de mensagem em pt-BR sem travessão", () => {
    const all = [
      boasVindas({ nome: "Ana", codigo: "X1", telefone: "(11) 9" }),
      conectorPronto({ nome: "Ana", url: "https://u", guia: "https://g" }),
      cobrancaAtraso({ nome: "Ana", linkFatura: "https://f" }),
    ];
    for (const t of all) expect(t).not.toMatch(/\u2014/);
    expect(all[0]).toContain("X1");
  });

  it("runtime cria contexto por cliente ativo", async () => {
    const dir = tmpDir();
    const config = loadConfig(hostedEnv(dir));
    const wa = new FakeWhatsApp();
    const rt = new Runtime(config, {
      wa,
      tts: new FakeTts(),
      stt: new FakeStt(),
      llm: new FakeLlm(),
      images: new FakeImages(),
      video: new FakeVideo(),
    });
    const t = await rt.tenants!.create({ nome: "Ana", telefone: "5511911112222" }, "t");
    await rt.tenants!.transition(t.id, "aguardando_instancia", "t");
    await rt.provisioning!.createInstance(t.id);
    await rt.provisioning!.activate(t.id);
    const ctxs = await rt.activeContexts();
    expect(ctxs).toHaveLength(1);
    expect(ctxs[0]!.tenantId).toBe(t.id);
    expect((await ctxs[0]!.numbers.get()).instancia).toBe(`wvm-${t.id}`);
    expect(rt.tenantContext(await rt.tenants!.get(t.id))).toBe(ctxs[0]);
  });
});

describe("painel do operador (admin)", () => {
  let dir: string;
  beforeEach(() => {
    dir = tmpDir();
    for (const [k, v] of Object.entries(hostedEnv(dir))) vi.stubEnv(k, v as string);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("cria, lista, cria instância, ativa, suspende e desativa", async () => {
    const lines: string[] = [];
    const out = (s: string) => lines.push(s);
    const providers = {
      wa: new FakeWhatsApp(),
      tts: new FakeTts(),
      stt: new FakeStt(),
      llm: new FakeLlm(),
      images: new FakeImages(),
      video: new FakeVideo(),
    };
    expect(await runAdmin(["listar"], out, providers)).toBe(0);
    expect(lines.pop()).toBe("Nenhum cliente ainda.");
    await runAdmin(["criar-cliente", "--nome", "Bia", "--telefone", "11977776666"], out, providers);
    const id = /Cliente criado: (\S+)/.exec(lines.pop()!)![1]!;
    await runAdmin(["criar-instancia", id], out, providers);
    expect(lines.join("\n")).toContain("ABCD-1234");
    await runAdmin(["codigo-pareamento", id, "11977776666"], out, providers);
    await runAdmin(["ativar", id, "--enviar"], out, providers);
    expect(lines.join("\n")).toMatch(/\/mcp\/wvm_/);
    lines.length = 0;
    await runAdmin(["ver", id], out, providers);
    expect(lines[0]).toContain('"temToken": true');
    expect(lines[0]).not.toContain("tokenHash");
    await runAdmin(["suspender", id, "teste"], out, providers);
    expect(lines.pop()).toContain("suspenso");
    await runAdmin(["desativar", id], out, providers);
    expect(lines.pop()).toContain("desativado");
    expect(await runAdmin(["inexistente"], out, providers)).toBe(1);
    await expect(runAdmin(["ver"], out, providers)).rejects.toThrow(/id do cliente/);
  });
});
