import { test } from "node:test";
import assert from "node:assert/strict";
import { criarArmazenamentoMemoria, criarArmazenamentoRedis } from "../api/_lib/armazenamento.js";
import { cobrancaEmAberto, ehAssinaturaDoPlano } from "../api/_lib/asaas.js";
import { URLS_ASAAS, lerConfig } from "../api/_lib/config.js";
import { hojeEm } from "../api/_lib/datas.js";
import { verificarLimite } from "../api/_lib/limite.js";

test("hojeEm usa o fuso de São Paulo, não o UTC", () => {
  assert.equal(hojeEm("America/Sao_Paulo", new Date("2026-12-13T02:30:00Z")), "2026-12-12");
  assert.equal(hojeEm("America/Sao_Paulo", new Date("2026-12-13T03:30:00Z")), "2026-12-13");
});

test("lerConfig escolhe a URL do Asaas pelo ambiente", () => {
  assert.equal(lerConfig({}).asaasBaseUrl, URLS_ASAAS.sandbox);
  assert.equal(lerConfig({ ASAAS_ENV: "production" }).asaasBaseUrl, "https://api.asaas.com/v3");
  assert.equal(lerConfig({ ASAAS_ENV: "qualquer" }).asaasBaseUrl, "https://api-sandbox.asaas.com/v3");
  assert.equal(lerConfig({}).valorPlano, 49.9);
  assert.equal(lerConfig({ PLAN_VALUE: "59,90" }).valorPlano, 59.9);
  assert.equal(lerConfig({ SITE_URL: "https://x.exemplo/" }).origemSite, "https://x.exemplo");
  assert.throws(() => lerConfig({ PLAN_VALUE: "-1" }));
  assert.throws(() => lerConfig({ SITE_URL: "não é url" }));
});

test("limite em janela fixa", async () => {
  const arm = criarArmazenamentoMemoria();
  const regra = { maximo: 2, janelaSeg: 60 };
  const t = 1_000_000_000_000;
  assert.equal((await verificarLimite(arm, "ip", regra, t)).permitido, true);
  assert.equal((await verificarLimite(arm, "ip", regra, t)).permitido, true);
  assert.equal((await verificarLimite(arm, "ip", regra, t)).permitido, false);
  assert.equal((await verificarLimite(arm, "ip", regra, t + 60_000)).permitido, true, "janela nova zera");
});

test("armazenamento em memória: setNX, expiração e incr", async () => {
  let agora = 0;
  const arm = criarArmazenamentoMemoria(() => agora);
  assert.equal(await arm.setNX("k", 1, 10), true);
  assert.equal(await arm.setNX("k", 2, 10), false);
  agora = 11_000;
  assert.equal(await arm.get("k"), null);
  assert.equal(await arm.setNX("k", 3, 10), true);
  assert.equal(await arm.incr("n", 5), 1);
  assert.equal(await arm.incr("n", 5), 2);
});

test("armazenamento Redis (Upstash REST): monta os comandos certos", async () => {
  const chamadas = [];
  const fetchImpl = async (url, init) => {
    const corpo = JSON.parse(init.body);
    chamadas.push({ url, corpo, auth: init.headers.Authorization });
    if (url.endsWith("/pipeline")) return Response.json([{ result: 3 }, { result: 1 }]);
    if (corpo[0] === "SET") return Response.json({ result: corpo.includes("NX") && corpo[1] === "existe" ? null : "OK" });
    if (corpo[0] === "GET") return Response.json({ result: JSON.stringify({ a: 1 }) });
    return Response.json({ result: 1 });
  };
  const arm = criarArmazenamentoRedis({ url: "https://redis.exemplo", token: "tk", fetchImpl });
  assert.equal(await arm.setNX("novo", "x", 60), true);
  assert.equal(await arm.setNX("existe", "x", 60), false);
  assert.deepEqual(await arm.get("k"), { a: 1 });
  assert.equal(await arm.incr("c", 600), 3);
  assert.deepEqual(chamadas[0].corpo, ["SET", "novo", '"x"', "NX", "EX", "60"]);
  assert.equal(chamadas[0].auth, "Bearer tk");
  assert.deepEqual(chamadas.at(-1).corpo, [["INCR", "c"], ["EXPIRE", "c", "600", "NX"]]);
});

test("cobrancaEmAberto pega a pendente mais antiga com invoiceUrl", () => {
  const lista = {
    data: [
      { status: "RECEIVED", dueDate: "2026-11-12", invoiceUrl: "a" },
      { status: "PENDING", dueDate: "2027-01-12", invoiceUrl: "c" },
      { status: "OVERDUE", dueDate: "2026-12-12", invoiceUrl: "b" },
      { status: "PENDING", dueDate: "2026-10-12", invoiceUrl: "x", deleted: true },
    ],
  };
  assert.equal(cobrancaEmAberto(lista).invoiceUrl, "b");
  assert.equal(cobrancaEmAberto({ data: [] }), null);
  assert.equal(cobrancaEmAberto(null), null);
});

test("ehAssinaturaDoPlano exige ativa, não apagada e com o prefixo", () => {
  assert.equal(ehAssinaturaDoPlano({ status: "ACTIVE", externalReference: "wvm:hospedado:1" }, "wvm:hospedado:"), true);
  assert.equal(ehAssinaturaDoPlano({ status: "INACTIVE", externalReference: "wvm:hospedado:1" }, "wvm:hospedado:"), false);
  assert.equal(ehAssinaturaDoPlano({ status: "ACTIVE", externalReference: "outro" }, "wvm:hospedado:"), false);
  assert.equal(ehAssinaturaDoPlano({ status: "ACTIVE", deleted: true, externalReference: "wvm:hospedado:1" }, "wvm:hospedado:"), false);
});
