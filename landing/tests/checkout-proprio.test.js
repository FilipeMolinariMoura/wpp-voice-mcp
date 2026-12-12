import { test } from "node:test";
import assert from "node:assert/strict";
import { tratarAssinar } from "../api/assinar.js";
import { tratarPagamento } from "../api/pagamento.js";
import { criarArmazenamentoMemoria } from "../api/_lib/armazenamento.js";
import { PREFIXO_REFERENCIA } from "../api/_lib/config.js";
import { assinarRecibo } from "../api/_lib/recibo.js";
import { validarCartao, bandeiraDoCartao, validadeDoCartao } from "../js/validacao.js";
import { criarAsaasFalso } from "./_asaas-falso.js";

const ENV = { ASAAS_API_KEY: "chave-de-teste-sem-valor", ASAAS_ENV: "production", SITE_URL: "https://site.exemplo", PLAN_VALUE: "49.90" };
const ORIGEM = "https://site.exemplo";
const BASE = { nome: "Ana Paula Souza", email: "ana@exemplo.com.br", cpfCnpj: "529.982.247-25", telefone: "(11) 91234-5678", aceite: true, site: "" };
const CARTAO = { numero: "4111 1111 1111 1111", titular: "Ana P Souza", validade: "12/30", cvv: "123", cep: "01310-100", numeroEndereco: "100" };

function pedido(corpo, ip = "1.2.3.4") {
  return new Request("https://site.exemplo/api/assinar", {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": ip, origin: ORIGEM },
    body: JSON.stringify(corpo),
  });
}

function preparar(opcoes) {
  const asaas = criarAsaasFalso(opcoes);
  const armazenamento = criarArmazenamentoMemoria();
  const chamar = (corpo, ip) => tratarAssinar(pedido(corpo, ip), { env: ENV, fetchImpl: asaas.fetchFalso, armazenamento });
  const status = (id, r) => tratarPagamento(new Request(`https://site.exemplo/api/pagamento?id=${id}&r=${r}`), { env: ENV, fetchImpl: asaas.fetchFalso, armazenamento });
  return { asaas, armazenamento, chamar, status };
}

test("Pix: cria assinatura PIX e devolve QR Code, copia e cola e recibo", async () => {
  const { asaas, chamar } = preparar();
  const r = await chamar({ ...BASE, forma: "pix" });
  const j = await r.json();
  assert.equal(r.status, 200);
  assert.equal(j.tipo, "pix");
  assert.equal(j.qrCode, "iVBORw0KGgo=");
  assert.match(j.copiaCola, /^00020126pix-pay_/);
  assert.ok(j.recibo && j.pagamentoId);
  const criar = asaas.estado.chamadas.find((c) => c.metodo === "POST" && c.caminho === "/subscriptions");
  assert.equal(criar.corpo.billingType, "PIX");
  assert.equal(criar.corpo.value, 49.9);
  assert.ok(criar.corpo.externalReference.startsWith(PREFIXO_REFERENCIA));
});

test("Boleto: devolve link do boleto e linha digitável", async () => {
  const { chamar } = preparar();
  const j = await (await chamar({ ...BASE, forma: "BOLETO" })).json();
  assert.equal(j.tipo, "boleto");
  assert.match(j.boletoUrl, /boleto$/);
  assert.match(j.linha, /^\d{40,}/);
});

test("Cartão aprovado: manda cartão, titular e IP ao Asaas e responde pago", async () => {
  const { asaas, chamar } = preparar();
  const j = await (await chamar({ ...BASE, forma: "CREDIT_CARD", cartao: CARTAO }, "9.9.9.9")).json();
  assert.equal(j.tipo, "pago");
  const criar = asaas.estado.chamadas.find((c) => c.metodo === "POST" && c.caminho === "/subscriptions");
  assert.equal(criar.corpo.billingType, "CREDIT_CARD");
  assert.deepEqual(criar.corpo.creditCard, { holderName: "ANA P SOUZA", number: "4111111111111111", expiryMonth: "12", expiryYear: "2030", ccv: "123" });
  assert.equal(criar.corpo.creditCardHolderInfo.postalCode, "01310100");
  assert.equal(criar.corpo.creditCardHolderInfo.cpfCnpj, "52998224725");
  assert.equal(criar.corpo.remoteIp, "9.9.9.9");
  // nada do cartão fica guardado na assinatura de mentira (o Asaas real também não devolve)
  assert.equal(JSON.stringify(asaas.estado.assinaturas).includes("4111111111111111"), false);
});

test("Cartão recusado: 422 com a mensagem do Asaas e nada criado", async () => {
  const { asaas, chamar } = preparar();
  const r = await chamar({ ...BASE, forma: "CREDIT_CARD", cartao: { ...CARTAO, numero: "4000 0000 0000 0002" } });
  const j = await r.json();
  assert.equal(r.status, 422);
  assert.match(j.erro, /não autorizada/);
  assert.equal(asaas.estado.assinaturas.length, 0);
});

test("Cartão inválido nem chega ao Asaas", async () => {
  const { asaas, chamar } = preparar();
  const r = await chamar({ ...BASE, forma: "CREDIT_CARD", cartao: { ...CARTAO, numero: "4111 1111 1111 1112", cvv: "1" } });
  const j = await r.json();
  assert.equal(r.status, 422);
  assert.ok(j.erros.numero && j.erros.cvv);
  assert.equal(asaas.estado.chamadas.length, 0);
});

test("Trocar de Pix para cartão remove a assinatura não paga e cria a nova", async () => {
  const { asaas, chamar } = preparar();
  await chamar({ ...BASE, forma: "PIX" });
  const j = await (await chamar({ ...BASE, forma: "CREDIT_CARD", cartao: CARTAO })).json();
  assert.equal(j.tipo, "pago");
  assert.ok(asaas.estado.chamadas.some((c) => c.metodo === "DELETE"));
  assert.equal(asaas.estado.assinaturas.filter((s) => !s.deleted).length, 1);
});

test("Pix de novo com a mesma forma reaproveita a cobrança em aberto", async () => {
  const { asaas, chamar } = preparar();
  const a = await (await chamar({ ...BASE, forma: "PIX" })).json();
  const b = await (await chamar({ ...BASE, forma: "PIX" })).json();
  assert.equal(a.pagamentoId, b.pagamentoId);
  assert.equal(asaas.estado.assinaturas.length, 1);
});

test("Quem já pagou não ganha outra assinatura", async () => {
  const { asaas, chamar } = preparar();
  await chamar({ ...BASE, forma: "CREDIT_CARD", cartao: CARTAO });
  const j = await (await chamar({ ...BASE, forma: "PIX" })).json();
  assert.equal(j.tipo, "ja-assinante");
  assert.equal(asaas.estado.assinaturas.length, 1);
});

test("Dois pedidos ao mesmo tempo: o segundo recebe 409 e não cobra duas vezes", async () => {
  const { asaas, chamar } = preparar();
  const [a, b] = await Promise.all([chamar({ ...BASE, forma: "CREDIT_CARD", cartao: CARTAO }), chamar({ ...BASE, forma: "CREDIT_CARD", cartao: CARTAO }, "5.5.5.5")]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.equal(asaas.estado.assinaturas.length, 1);
});

test("Status do pagamento exige o recibo certo", async () => {
  const { asaas, chamar, status } = preparar();
  const j = await (await chamar({ ...BASE, forma: "PIX" })).json();
  assert.equal((await status(j.pagamentoId, "recibo-falso")).status, 404);
  let s = await (await status(j.pagamentoId, j.recibo)).json();
  assert.deepEqual(s, { ok: true, pago: false, status: "PENDING" });
  asaas.estado.cobrancas.find((c) => c.id === j.pagamentoId).status = "RECEIVED";
  s = await (await status(j.pagamentoId, j.recibo)).json();
  assert.equal(s.pago, true);
  assert.notEqual(assinarRecibo(j.pagamentoId, { asaasApiKey: "outra" }), j.recibo);
});

test("validação de cartão: bandeira, validade e CVV da Amex", () => {
  assert.equal(bandeiraDoCartao("3782 822463 10005"), "amex");
  assert.equal(bandeiraDoCartao("6362 9700 0045 7013"), "elo");
  assert.equal(validadeDoCartao("13/30"), null);
  assert.deepEqual(validadeDoCartao("1/2031"), { mes: "01", ano: "2031" });
  const amex = validarCartao({ ...CARTAO, numero: "378282246310005", cvv: "123" });
  assert.ok(amex.erros.cvv);
  assert.equal(validarCartao({ ...CARTAO, numero: "378282246310005", cvv: "1234" }).cartao.cvv, "1234");
});
