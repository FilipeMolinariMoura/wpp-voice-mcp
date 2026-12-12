import { test } from "node:test";
import assert from "node:assert/strict";
import { tratarAssinar } from "../api/assinar.js";
import { criarArmazenamentoMemoria } from "../api/_lib/armazenamento.js";
import { PREFIXO_REFERENCIA } from "../api/_lib/config.js";
import { criarAsaasFalso } from "./_asaas-falso.js";

const ENV = {
  ASAAS_API_KEY: "chave-de-teste-sem-valor",
  ASAAS_ENV: "production",
  SITE_URL: "https://site.exemplo",
  PLAN_VALUE: "49.90",
};
const ORIGEM = "https://site.exemplo";
const CORPO = { nome: "Ana Paula Souza", email: "ana@exemplo.com.br", cpfCnpj: "529.982.247-25", telefone: "(11) 91234-5678", aceite: true, site: "" };

function pedido(corpo = CORPO, { origem = ORIGEM, metodo = "POST", ip = "1.2.3.4", tipo = "application/json" } = {}) {
  const headers = { "content-type": tipo, "x-real-ip": ip };
  if (origem) headers.origin = origem;
  return new Request("https://site.exemplo/api/assinar", { method: metodo, headers, body: metodo === "POST" ? JSON.stringify(corpo) : undefined });
}

function preparar(opcoes) {
  const asaas = criarAsaasFalso(opcoes);
  const armazenamento = criarArmazenamentoMemoria();
  const chamar = (req, env = ENV) => tratarAssinar(req, { env, fetchImpl: asaas.fetchFalso, armazenamento });
  return { asaas, armazenamento, chamar };
}

test("fluxo feliz: cria cliente e assinatura mensal e devolve a fatura", async () => {
  const { asaas, armazenamento, chamar } = preparar();
  const r = await chamar(pedido());
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.invoiceUrl, "https://sandbox.asaas.com/i/abc123");
  assert.equal(r.headers.get("access-control-allow-origin"), ORIGEM);

  const criarCliente = asaas.estado.chamadas.find((c) => c.metodo === "POST" && c.caminho === "/customers");
  assert.deepEqual(
    { name: criarCliente.corpo.name, cpfCnpj: criarCliente.corpo.cpfCnpj, email: criarCliente.corpo.email, mobilePhone: criarCliente.corpo.mobilePhone },
    { name: "Ana Paula Souza", cpfCnpj: "52998224725", email: "ana@exemplo.com.br", mobilePhone: "11912345678" },
  );
  const sub = asaas.estado.chamadas.find((c) => c.metodo === "POST" && c.caminho === "/subscriptions").corpo;
  assert.equal(sub.billingType, "UNDEFINED");
  assert.equal(sub.cycle, "MONTHLY");
  assert.equal(sub.value, 49.9);
  assert.match(sub.nextDueDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(sub.externalReference.startsWith(PREFIXO_REFERENCIA));
  assert.equal(sub.callback, undefined, "callback só com ASAAS_CALLBACK=true");

  const cab = asaas.estado.chamadas[0].headers;
  assert.equal(cab.access_token, ENV.ASAAS_API_KEY);
  assert.ok(cab["User-Agent"]);
  assert.ok(await armazenamento.get(`assinatura:${asaas.estado.assinaturas[0].id}`), "guarda a assinatura para o filtro do webhook");
});

test("segundo envio com os mesmos dados reaproveita cliente e fatura (sem assinatura duplicada)", async () => {
  const { asaas, chamar } = preparar();
  await chamar(pedido(CORPO, { ip: "9.9.9.1" }));
  const r = await chamar(pedido(CORPO, { ip: "9.9.9.2" }));
  assert.equal((await r.json()).invoiceUrl, "https://sandbox.asaas.com/i/abc123");
  assert.equal(asaas.estado.clientes.length, 1);
  assert.equal(asaas.estado.assinaturas.length, 1);
});

test("assinatura já paga: avisa que já é assinante", async () => {
  const { asaas, chamar } = preparar();
  await chamar(pedido());
  asaas.estado.cobrancas[0].status = "RECEIVED";
  const j = await (await chamar(pedido(CORPO, { ip: "5.5.5.5" }))).json();
  assert.equal(j.jaAssinante, true);
  assert.equal(asaas.estado.assinaturas.length, 1);
});

test("mesmo CPF com outro e-mail não reaproveita o cadastro de outra pessoa", async () => {
  const { asaas, chamar } = preparar();
  await chamar(pedido());
  await chamar(pedido({ ...CORPO, email: "outra@exemplo.com" }, { ip: "8.8.8.8" }));
  assert.equal(asaas.estado.clientes.length, 2);
  assert.equal(asaas.estado.assinaturas.length, 2);
});

test("callback de sucesso só quando ASAAS_CALLBACK=true", async () => {
  const { asaas, chamar } = preparar();
  await chamar(pedido(), { ...ENV, ASAAS_CALLBACK: "true" });
  const sub = asaas.estado.chamadas.find((c) => c.metodo === "POST" && c.caminho === "/subscriptions").corpo;
  assert.deepEqual(sub.callback, { successUrl: "https://site.exemplo/obrigado.html", autoRedirect: true });
});

test("sem cobrança gerada a tempo, manda para obrigado com aviso de e-mail", async () => {
  const asaas = criarAsaasFalso({ gerarCobranca: false });
  const r = await tratarAssinar(pedido(), { env: ENV, fetchImpl: asaas.fetchFalso, armazenamento: criarArmazenamentoMemoria() });
  assert.equal((await r.json()).redirect, "/obrigado.html?fatura=email");
});

test("CORS: origem de fora recebe 403; preflight da origem certa recebe 204", async () => {
  const { chamar } = preparar();
  assert.equal((await chamar(pedido(CORPO, { origem: "https://golpe.exemplo" }))).status, 403);
  assert.equal((await chamar(pedido(CORPO, { origem: null }))).status, 403);
  const pre = await chamar(new Request("https://site.exemplo/api/assinar", { method: "OPTIONS", headers: { origin: ORIGEM } }));
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-methods"), "POST, OPTIONS");
  const preRuim = await chamar(new Request("https://site.exemplo/api/assinar", { method: "OPTIONS", headers: { origin: "https://x.exemplo" } }));
  assert.equal(preRuim.status, 403);
  assert.equal(preRuim.headers.get("access-control-allow-origin"), null);
});

test("CORS: localhost só fora de produção", async () => {
  const { chamar } = preparar();
  assert.equal((await chamar(pedido(CORPO, { origem: "http://localhost:3000" }))).status, 403);
  const r = await chamar(pedido(CORPO, { origem: "http://localhost:3000", ip: "7.7.7.7" }), { ...ENV, ASAAS_ENV: "sandbox" });
  assert.equal(r.status, 200);
});

test("limite por IP: a sexta tentativa em 10 minutos recebe 429", async () => {
  const { chamar } = preparar();
  const ruim = { ...CORPO, cpfCnpj: "123" };
  for (let i = 0; i < 5; i++) assert.equal((await chamar(pedido(ruim, { ip: "6.6.6.6" }))).status, 422);
  const r = await chamar(pedido(ruim, { ip: "6.6.6.6" }));
  assert.equal(r.status, 429);
  assert.ok(Number(r.headers.get("retry-after")) > 0);
  assert.equal((await chamar(pedido(ruim, { ip: "6.6.6.7" }))).status, 422, "outro IP segue livre");
});

test("validação no servidor devolve 422 com erro por campo", async () => {
  const { asaas, chamar } = preparar();
  const r = await chamar(pedido({ ...CORPO, telefone: "123", aceite: false }));
  const j = await r.json();
  assert.equal(r.status, 422);
  assert.ok(j.erros.telefone);
  assert.ok(j.erros.aceite);
  assert.equal(asaas.estado.chamadas.length, 0, "não chama o Asaas com dado inválido");
});

test("armadilha preenchida: resposta neutra e nada é criado", async () => {
  const { asaas, chamar } = preparar();
  const r = await chamar(pedido({ ...CORPO, site: "http://spam.exemplo" }));
  assert.equal(r.status, 200);
  assert.equal((await r.json()).invoiceUrl, undefined);
  assert.equal(asaas.estado.chamadas.length, 0);
});

test("erros de pedido: método, tipo de conteúdo e JSON quebrado", async () => {
  const { chamar } = preparar();
  assert.equal((await chamar(new Request("https://site.exemplo/api/assinar", { method: "GET", headers: { origin: ORIGEM } }))).status, 405);
  assert.equal((await chamar(pedido(CORPO, { tipo: "text/plain" }))).status, 415);
  const quebrado = new Request("https://site.exemplo/api/assinar", { method: "POST", headers: { origin: ORIGEM, "content-type": "application/json", "x-real-ip": "3.3.3.3" }, body: "{oi" });
  assert.equal((await chamar(quebrado)).status, 400);
  const grande = { ...CORPO, nome: "A".repeat(20000) };
  assert.equal((await chamar(pedido(grande, { ip: "3.3.3.4" }))).status, 413);
});

test("sem ASAAS_API_KEY: 503, sem chamar nada", async () => {
  const { asaas, chamar } = preparar();
  const r = await chamar(pedido(), { ...ENV, ASAAS_API_KEY: "" });
  assert.equal(r.status, 503);
  assert.equal(asaas.estado.chamadas.length, 0);
});

test("Asaas recusa o dado (400): a mensagem dele volta para a pessoa", async () => {
  const { chamar } = preparar();
  const r = await chamar(pedido({ ...CORPO, cpfCnpj: "000.000.001-91" }));
  const j = await r.json();
  assert.equal(r.status, 422);
  assert.match(j.erro, /CPF\/CNPJ informado é inválido/);
});

test("Asaas fora do ar: 502 com mensagem amigável", async () => {
  const armazenamento = criarArmazenamentoMemoria();
  const r = await tratarAssinar(pedido(), { env: ENV, armazenamento, fetchImpl: async () => new Response("erro", { status: 503 }) });
  assert.equal(r.status, 502);
  assert.match((await r.json()).erro, /Tente de novo/);
});

test("PLAN_VALUE inválido: checkout fora do ar em vez de cobrar errado", async () => {
  const { chamar } = preparar();
  assert.equal((await chamar(pedido(), { ...ENV, PLAN_VALUE: "abc" })).status, 503);
});
