import { test } from "node:test";
import assert from "node:assert/strict";
import { tratarWebhook } from "../api/asaas-webhook.js";
import { criarArmazenamentoMemoria } from "../api/_lib/armazenamento.js";
import { verificarAssinatura } from "../api/_lib/provisionamento.js";

const TOKEN = "token-do-webhook-com-mais-de-trinta-e-dois-caracteres";
const ENV = { ASAAS_WEBHOOK_TOKEN: TOKEN, PROVISIONING_WEBHOOK_URL: "https://n8n.exemplo/webhook/wvm", PROVISIONING_SECRET: "segredo-hmac", ASAAS_PROCESSAR_TODOS: "true" };

const evento = {
  id: "evt_http_1",
  event: "PAYMENT_RECEIVED",
  dateCreated: "2026-12-12 10:00:00",
  payment: { object: "payment", id: "pay_1", customer: "cus_1", subscription: "sub_1", value: 49.9, status: "RECEIVED" },
};

const pedido = (token, corpo = evento) =>
  new Request("https://site.exemplo/api/asaas-webhook", {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "asaas-access-token": token } : {}) },
    body: JSON.stringify(corpo),
  });

test("sem token, token errado ou sem token configurado: 401", async () => {
  const armazenamento = criarArmazenamentoMemoria();
  assert.equal((await tratarWebhook(pedido(null), { env: ENV, armazenamento })).status, 401);
  assert.equal((await tratarWebhook(pedido("errado"), { env: ENV, armazenamento })).status, 401);
  assert.equal((await tratarWebhook(pedido(TOKEN), { env: { ...ENV, ASAAS_WEBHOOK_TOKEN: "" }, armazenamento })).status, 401);
});

test("token certo: 200, gancho assinado e repetido ignorado", async () => {
  const armazenamento = criarArmazenamentoMemoria();
  const enviados = [];
  const fetchImpl = async (url, init) => {
    enviados.push({ url, init });
    return new Response("ok");
  };
  const r = await tratarWebhook(pedido(TOKEN), { env: ENV, armazenamento, fetchImpl });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).status, "ativa");
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].url, ENV.PROVISIONING_WEBHOOK_URL);
  assert.equal(verificarAssinatura(enviados[0].init.body, enviados[0].init.headers["X-WVM-Signature"], "segredo-hmac"), true);

  const de_novo = await tratarWebhook(pedido(TOKEN), { env: ENV, armazenamento, fetchImpl });
  assert.equal((await de_novo.json()).duplicado, true);
  assert.equal(enviados.length, 1);
});

test("método diferente de POST: 405", async () => {
  const r = await tratarWebhook(new Request("https://site.exemplo/api/asaas-webhook"), { env: ENV });
  assert.equal(r.status, 405);
});
