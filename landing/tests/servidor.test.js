import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { criarArmazenamentoArquivo } from "../api/_lib/armazenamento.js";
import { criarServidor } from "../servidor.mjs";

test("armazenamento em arquivo: grava no disco, sobrevive a reinício e respeita expiração", async () => {
  const pasta = mkdtempSync(join(tmpdir(), "wvm-estado-"));
  const caminho = join(pasta, "estado.json");
  try {
    let agora = 1_000;
    const a = criarArmazenamentoArquivo(caminho, () => agora);
    assert.equal(await a.setNX("evento:1", { ok: true }), true);
    assert.equal(await a.setNX("evento:1", { ok: true }), false, "idempotência");
    await a.set("curto", 1, 10);
    assert.equal(await a.incr("ip", 60), 1);
    assert.equal(await a.incr("ip", 60), 2);
    assert.equal(statSync(caminho).mode & 0o777, 0o600, "arquivo só do dono");

    // "Reinício": outra instância lendo o mesmo arquivo.
    agora = 20_000;
    const b = criarArmazenamentoArquivo(caminho, () => agora);
    assert.deepEqual(await b.get("evento:1"), { ok: true });
    assert.equal(await b.get("ip"), 2);
    assert.equal(await b.get("curto"), null, "expirado não volta");
    await b.del("evento:1");
    assert.equal(JSON.parse(readFileSync(caminho, "utf8"))["evento:1"], undefined);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

async function comServidor(opcoes, fn) {
  const servidor = criarServidor(opcoes);
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${servidor.address().port}`;
  try {
    await fn(base);
  } finally {
    await new Promise((ok) => servidor.close(ok));
  }
}

test("servidor: estáticos, atalhos, bloqueios e cabeçalhos", async () => {
  await comServidor({ env: { NOINDEX: "true", SITE_URL: "https://wpp.exemplo" } }, async (base) => {
    const inicio = await fetch(`${base}/`);
    assert.equal(inicio.status, 200);
    assert.match(inicio.headers.get("content-type"), /text\/html/);
    assert.match(inicio.headers.get("content-security-policy"), /default-src 'self'/);
    assert.equal(inicio.headers.get("x-robots-tag"), "noindex, nofollow");

    const instalar = await fetch(`${base}/instalar`);
    assert.equal(instalar.status, 200);
    assert.match(await instalar.text(), /instalar\.sh/);

    const script = await fetch(`${base}/instalar.sh`);
    assert.equal(script.status, 200);
    assert.match(script.headers.get("content-type"), /text\/plain/);

    for (const caminho of ["/servidor.mjs", "/api/_lib/config.js", "/tests/servidor.test.js", "/package.json", "/.env", "/../package.json", "/%2e%2e/package.json", "/%E0%A4%A"]) {
      const r = await fetch(`${base}${caminho}`);
      assert.equal(r.status, 404, caminho);
    }
    assert.equal((await fetch(`${base}/`, { method: "DELETE" })).status, 405);
    assert.equal(await (await fetch(`${base}/healthz`)).text(), "ok");
  });
});

test("servidor: repassa /api para as funções com o IP do X-Forwarded-For", async () => {
  const vistos = [];
  const funcao = async (request) => {
    vistos.push({ url: request.url, ip: request.headers.get("x-real-ip"), corpo: await request.text() });
    return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
  };
  await comServidor({ env: { SITE_URL: "https://wpp.exemplo" }, assinar: funcao, webhook: funcao }, async (base) => {
    await fetch(`${base}/api/asaas-webhook`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Forwarded-For": "203.0.113.9", "X-Real-IP": "6.6.6.6" },
      body: '{"id":"evt"}',
    });
    await fetch(`${base}/api/assinar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  });
  assert.equal(vistos[0].url, "https://wpp.exemplo/api/asaas-webhook");
  assert.equal(vistos[0].ip, "203.0.113.9", "X-Real-IP vindo de fora é ignorado");
  assert.equal(vistos[0].corpo, '{"id":"evt"}');
  assert.equal(vistos[1].ip, "127.0.0.1");
});
