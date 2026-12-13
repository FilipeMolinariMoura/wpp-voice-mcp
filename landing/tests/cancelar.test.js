import { test } from "node:test";
import assert from "node:assert/strict";
import { tratarCancelamento } from "../api/cancelar-assinatura.js";
import { assinarCorpo } from "../api/_lib/provisionamento.js";

const SEGREDO = "segredo-de-teste-cancelamento";
const ENV = { ASAAS_API_KEY: "chave-de-teste-sem-valor", ASAAS_ENV: "sandbox", PROVISIONING_SECRET: SEGREDO };

function pedido(corpo, cab = assinarCorpo(corpo, SEGREDO)) {
  return new Request("http://localhost/api/cancelar-assinatura", {
    method: "POST",
    headers: { "content-type": "application/json", ...(cab ? { "x-wvm-signature": cab } : {}) },
    body: corpo,
  });
}

function asaasFalso(status = 200) {
  const chamadas = [];
  const fetchImpl = async (url, init) => {
    chamadas.push({ url: String(url), metodo: init?.method });
    return new Response(JSON.stringify(status === 200 ? { deleted: true } : { errors: [] }), {
      status,
      headers: { "content-type": "application/json" },
    });
  };
  return { chamadas, fetchImpl };
}

test("cancelamento assinado remove a assinatura no Asaas", async () => {
  const { chamadas, fetchImpl } = asaasFalso();
  const r = await tratarCancelamento(pedido(JSON.stringify({ assinaturaId: "sub_abc123" })), { env: ENV, fetchImpl });
  assert.equal(r.status, 200);
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].metodo, "DELETE");
  assert.match(chamadas[0].url, /\/subscriptions\/sub_abc123$/);
});

test("sem assinatura válida: 401 e nada no Asaas", async () => {
  const { chamadas, fetchImpl } = asaasFalso();
  const corpo = JSON.stringify({ assinaturaId: "sub_abc123" });
  for (const cab of [null, "t=1,v1=00", assinarCorpo(corpo, "outro-segredo")]) {
    const r = await tratarCancelamento(pedido(corpo, cab), { env: ENV, fetchImpl });
    assert.equal(r.status, 401);
  }
  assert.equal(chamadas.length, 0);
});

test("id fora do formato é recusado; assinatura já removida conta como sucesso", async () => {
  const a = asaasFalso();
  const r1 = await tratarCancelamento(pedido(JSON.stringify({ assinaturaId: "../payments" })), { env: ENV, fetchImpl: a.fetchImpl });
  assert.equal(r1.status, 400);
  assert.equal(a.chamadas.length, 0);
  const b = asaasFalso(404);
  const r2 = await tratarCancelamento(pedido(JSON.stringify({ assinaturaId: "sub_sumiu" })), { env: ENV, fetchImpl: b.fetchImpl });
  assert.equal(r2.status, 200);
});

test("só POST", async () => {
  const r = await tratarCancelamento(new Request("http://localhost/api/cancelar-assinatura"), { env: ENV });
  assert.equal(r.status, 405);
});
