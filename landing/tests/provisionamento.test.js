import { test } from "node:test";
import assert from "node:assert/strict";
import { assinarCorpo, enviarProvisionamento, verificarAssinatura } from "../api/_lib/provisionamento.js";

const SEGREDO = "segredo-de-teste";

test("assinatura HMAC confere e detecta corpo alterado", () => {
  const corpo = JSON.stringify({ id: "evt_1", acao: "ativar" });
  const t = 1_800_000_000;
  const cab = assinarCorpo(corpo, SEGREDO, t);
  assert.match(cab, /^t=1800000000,v1=[0-9a-f]{64}$/);
  assert.equal(verificarAssinatura(corpo, cab, SEGREDO, { agora: t }), true);
  assert.equal(verificarAssinatura(corpo.replace("ativar", "desativar"), cab, SEGREDO, { agora: t }), false);
  assert.equal(verificarAssinatura(corpo, cab, "outro-segredo", { agora: t }), false);
});

test("assinatura velha (replay) é recusada", () => {
  const corpo = "{}";
  const cab = assinarCorpo(corpo, SEGREDO, 1000);
  assert.equal(verificarAssinatura(corpo, cab, SEGREDO, { agora: 1000 + 301 }), false);
  assert.equal(verificarAssinatura(corpo, cab, SEGREDO, { agora: 1000 + 299 }), true);
});

test("cabeçalho malformado é recusado sem lançar erro", () => {
  for (const cab of [undefined, "", "lixo", "t=abc,v1=xyz", "t=1,v1=zz"]) {
    assert.equal(verificarAssinatura("{}", cab, SEGREDO, { agora: 1 }), false);
  }
});

test("enviarProvisionamento: sem URL não faz nada; com URL envia assinado", async () => {
  assert.deepEqual(await enviarProvisionamento({ id: "e" }, { provisionamentoUrl: "" }), { enviado: false, motivo: "sem-url" });

  let recebido;
  const fetchFalso = async (url, init) => {
    recebido = { url, init };
    return new Response("ok", { status: 200 });
  };
  const config = { provisionamentoUrl: "https://n8n.exemplo/webhook/wvm", provisionamentoSegredo: SEGREDO, provisionamentoTimeoutMs: 1000 };
  await enviarProvisionamento({ id: "evt_9", acao: "ativar" }, config, fetchFalso);
  assert.equal(recebido.url, config.provisionamentoUrl);
  assert.equal(recebido.init.headers["X-WVM-Event-Id"], "evt_9");
  assert.equal(verificarAssinatura(recebido.init.body, recebido.init.headers["X-WVM-Signature"], SEGREDO), true);
});

test("enviarProvisionamento: destino com erro lança; URL sem segredo lança", async () => {
  const config = { provisionamentoUrl: "https://n8n.exemplo/x", provisionamentoSegredo: SEGREDO, provisionamentoTimeoutMs: 1000 };
  await assert.rejects(enviarProvisionamento({ id: "e" }, config, async () => new Response("", { status: 500 })));
  await assert.rejects(enviarProvisionamento({ id: "e" }, { ...config, provisionamentoSegredo: "" }));
});
