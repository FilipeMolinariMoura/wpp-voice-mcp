import { test } from "node:test";
import assert from "node:assert/strict";
import { criarArmazenamentoMemoria } from "../api/_lib/armazenamento.js";
import { DESCRICAO_PLANO, PREFIXO_REFERENCIA } from "../api/_lib/config.js";
import { anterior, eventoDoPlano, processarEvento, resumirEvento, tokenConfere } from "../api/_lib/webhook.js";

const silencioso = { warn() {}, error() {} };

function pagamento(evento, { id = "evt_1", data = "2026-12-12 10:00:00", pagamentoId = "pay_1", ref = `${PREFIXO_REFERENCIA}abc`, sub = "sub_1" } = {}) {
  return {
    id,
    event: evento,
    dateCreated: data,
    payment: { object: "payment", id: pagamentoId, customer: "cus_1", subscription: sub, value: 49.9, status: "CONFIRMED", externalReference: ref, invoiceUrl: "https://sandbox.asaas.com/i/x" },
  };
}

function preparar({ falhar = 0 } = {}) {
  const armazenamento = criarArmazenamentoMemoria();
  const enviados = [];
  let falhas = falhar;
  const enviar = async (e) => {
    if (falhas-- > 0) throw new Error("n8n fora do ar");
    enviados.push(e);
    return { enviado: true };
  };
  return { armazenamento, enviados, deps: { armazenamento, enviar, log: silencioso } };
}

test("tokenConfere: igual passa, diferente ou vazio não", () => {
  assert.equal(tokenConfere("segredo-longo-de-teste-123", "segredo-longo-de-teste-123"), true);
  assert.equal(tokenConfere("segredo-longo-de-teste-124", "segredo-longo-de-teste-123"), false);
  assert.equal(tokenConfere("curto", "segredo-longo-de-teste-123"), false, "tamanhos diferentes não lançam erro");
  assert.equal(tokenConfere(null, "segredo"), false);
  assert.equal(tokenConfere("", ""), false, "sem token configurado, nada passa");
  assert.equal(tokenConfere("qualquer", undefined), false);
});

test("anterior compara datas do Asaas", () => {
  assert.equal(anterior("2026-12-11 23:59:59", "2026-12-12 00:00:00"), true);
  assert.equal(anterior("2026-12-12 00:00:00", "2026-12-12 00:00:00"), false);
  assert.equal(anterior("lixo", "2026-12-12 00:00:00"), false);
});

test("PAYMENT_CONFIRMED ativa a conta e dispara o provisionamento", async () => {
  const { armazenamento, enviados, deps } = preparar();
  const r = await processarEvento(pagamento("PAYMENT_CONFIRMED"), deps);
  assert.equal(r.status, 200);
  assert.equal(r.corpo.status, "ativa");
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].acao, "ativar");
  assert.equal(enviados[0].id, "evt_1");
  assert.equal(enviados[0].assinatura.id, "sub_1");
  assert.equal((await armazenamento.get("conta:cus_1")).status, "ativa");
});

test("idempotência: o mesmo evento duas vezes só processa uma", async () => {
  const { enviados, deps } = preparar();
  const e = pagamento("PAYMENT_RECEIVED");
  const a = await processarEvento(e, deps);
  const b = await processarEvento(e, deps);
  assert.equal(a.corpo.acao, "ativar");
  assert.equal(b.status, 200);
  assert.equal(b.corpo.duplicado, true);
  assert.equal(enviados.length, 1);
});

test("CONFIRMED e depois RECEIVED da mesma cobrança não disparam o gancho duas vezes", async () => {
  const { enviados, deps } = preparar();
  await processarEvento(pagamento("PAYMENT_CONFIRMED", { id: "evt_a" }), deps);
  const r = await processarEvento(pagamento("PAYMENT_RECEIVED", { id: "evt_b", data: "2026-12-12 10:05:00" }), deps);
  assert.equal(r.corpo.provisionamento, "sem mudança");
  assert.equal(enviados.length, 1);
});

test("PAYMENT_OVERDUE marca em atraso; SUBSCRIPTION_DELETED e PAYMENT_REFUNDED inativam", async () => {
  const { armazenamento, deps } = preparar();
  await processarEvento(pagamento("PAYMENT_CONFIRMED", { id: "e1", data: "2026-12-01 10:00:00" }), deps);
  await processarEvento(pagamento("PAYMENT_OVERDUE", { id: "e2", data: "2027-01-02 10:00:00", pagamentoId: "pay_2" }), deps);
  assert.equal((await armazenamento.get("conta:cus_1")).status, "em_atraso");
  await processarEvento(pagamento("PAYMENT_REFUNDED", { id: "e3", data: "2027-01-03 10:00:00", pagamentoId: "pay_2" }), deps);
  assert.equal((await armazenamento.get("conta:cus_1")).status, "inativa");

  const outro = preparar();
  const r = await processarEvento(
    {
      id: "e9",
      event: "SUBSCRIPTION_DELETED",
      dateCreated: "2027-02-01 10:00:00",
      subscription: { id: "sub_9", customer: "cus_9", externalReference: `${PREFIXO_REFERENCIA}x`, value: 49.9, deleted: true },
    },
    outro.deps,
  );
  assert.equal(r.corpo.status, "inativa");
  assert.equal(outro.enviados[0].acao, "desativar");
});

test("evento mais antigo não desfaz estado mais novo", async () => {
  const { armazenamento, enviados, deps } = preparar();
  await processarEvento(pagamento("PAYMENT_RECEIVED", { id: "novo", data: "2026-12-12 10:00:00", pagamentoId: "pay_2" }), deps);
  const r = await processarEvento(pagamento("PAYMENT_OVERDUE", { id: "velho", data: "2026-12-10 10:00:00", pagamentoId: "pay_1" }), deps);
  assert.equal(r.corpo.ignorado, "evento antigo");
  assert.equal((await armazenamento.get("conta:cus_1")).status, "ativa");
  assert.equal(enviados.length, 1);
});

test("falha no provisionamento solta a trava e devolve 502; o reenvio do Asaas processa", async () => {
  const { enviados, deps } = preparar({ falhar: 1 });
  const e = pagamento("PAYMENT_CONFIRMED");
  const primeira = await processarEvento(e, deps);
  assert.equal(primeira.status, 502);
  const reenvio = await processarEvento(e, deps);
  assert.equal(reenvio.status, 200);
  assert.equal(reenvio.corpo.acao, "ativar");
  assert.equal(enviados.length, 1);
});

test("eventos sem ação e eventos de outros produtos são aceitos e ignorados", async () => {
  const { enviados, deps } = preparar();
  const semAcao = await processarEvento(pagamento("PAYMENT_CREATED"), deps);
  assert.equal(semAcao.corpo.ignorado, "evento sem ação");
  const outroProduto = await processarEvento(pagamento("PAYMENT_CONFIRMED", { ref: "prisma:123", sub: "sub_prisma" }), deps);
  assert.equal(outroProduto.corpo.ignorado, "não é deste produto");
  const avulsa = await processarEvento(pagamento("PAYMENT_CONFIRMED", { sub: null }), deps);
  assert.equal(avulsa.corpo.ignorado, "não é deste produto");
  assert.equal(enviados.length, 0);
});

test("filtro de produto: prefixo, descrição ou assinatura conhecida", async () => {
  const armazenamento = criarArmazenamentoMemoria();
  const base = { assinaturaId: "sub_x", referencia: null, descricao: null };
  assert.equal(await eventoDoPlano({ ...base, referencia: `${PREFIXO_REFERENCIA}1` }, { armazenamento }), true);
  assert.equal(await eventoDoPlano({ ...base, descricao: `Parcela de ${DESCRICAO_PLANO}` }, { armazenamento }), true);
  assert.equal(await eventoDoPlano(base, { armazenamento }), false);
  await armazenamento.set("assinatura:sub_x", { clienteId: "cus" });
  assert.equal(await eventoDoPlano(base, { armazenamento }), true);
  assert.equal(await eventoDoPlano({ assinaturaId: null, clienteId: "c" }, { armazenamento, processarTodos: true }), true);
});

test("evento malformado devolve 400", async () => {
  const { deps } = preparar();
  assert.equal((await processarEvento({}, deps)).status, 400);
  assert.equal((await processarEvento({ id: 1, event: "X" }, deps)).status, 400);
  assert.equal((await processarEvento(null, deps)).status, 400);
});

test("enriquecer: dados do cliente vão no gancho; falha ao enriquecer não derruba", async () => {
  const { enviados, deps } = preparar();
  await processarEvento(pagamento("PAYMENT_CONFIRMED", { id: "x1" }), { ...deps, enriquecer: async () => ({ nome: "Ana", email: "ana@x.com", telefone: "11912345678" }) });
  assert.equal(enviados[0].cliente.nome, "Ana");
  const outro = preparar();
  const r = await processarEvento(pagamento("PAYMENT_CONFIRMED", { id: "x2" }), { ...outro.deps, enriquecer: async () => { throw new Error("timeout"); } });
  assert.equal(r.status, 200);
  assert.equal(outro.enviados[0].cliente.asaasId, "cus_1");
});

test("resumirEvento ignora campos desconhecidos", () => {
  const r = resumirEvento({ id: "e", event: "PAYMENT_RECEIVED", campoNovo: 1, payment: { id: "p", customer: "c", subscription: "s", outro: true } });
  assert.equal(r.clienteId, "c");
  assert.equal(r.assinaturaId, "s");
});

test("link de pagamento do plano: reconhece a primeira cobrança pelo paymentLink e as seguintes pela assinatura", async () => {
  const armazenamento = criarArmazenamentoMemoria();
  const primeira = resumirEvento({ id: "evt_l1", event: "PAYMENT_CONFIRMED", payment: { id: "pay_1", customer: "cus_1", subscription: "sub_1", paymentLink: "lnk_plano" } });
  assert.equal(await eventoDoPlano(primeira, { armazenamento, linksDoPlano: ["lnk_plano"] }), true);
  const seguinte = resumirEvento({ id: "evt_l2", event: "PAYMENT_CONFIRMED", payment: { id: "pay_2", customer: "cus_1", subscription: "sub_1" } });
  assert.equal(await eventoDoPlano(seguinte, { armazenamento, linksDoPlano: ["lnk_plano"] }), true);
  const outroLink = resumirEvento({ id: "evt_l3", event: "PAYMENT_CONFIRMED", payment: { id: "pay_3", customer: "cus_2", subscription: "sub_2", paymentLink: "lnk_outro" } });
  assert.equal(await eventoDoPlano(outroLink, { armazenamento, linksDoPlano: ["lnk_plano"] }), false);
});
