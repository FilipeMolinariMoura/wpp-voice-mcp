import assert from "node:assert/strict";
import { test } from "node:test";
import { medirFala } from "../app/src/paginas/painel/medirFala.js";

const TAXA = 16000;
/** Fala de mentira: blocos de som com pausas, por cima de um chiado de fundo. */
function gravacao(segundos, voz, fundo) {
  const a = new Float32Array(segundos * TAXA);
  for (let i = 0; i < a.length; i++) {
    const t = i / TAXA;
    const falando = t % 1.2 < 0.95;
    const s = (falando ? voz * Math.sin(2 * Math.PI * 180 * t) : 0) + fundo * (Math.random() * 2 - 1);
    a[i] = Math.max(-1, Math.min(1, s));
  }
  return a;
}

test("gravação limpa passa e não pede limpeza de ruído", () => {
  const m = medirFala(gravacao(16, 0.3, 0.0005), TAXA);
  assert.equal(m.problema, null);
  assert.equal(m.ruido, false);
  assert.ok(m.fala > 11 && m.fala < 14, String(m.fala));
});
test("aponta curto, baixo, estourado e barulho", () => {
  assert.equal(medirFala(gravacao(6, 0.3, 0.0005), TAXA).problema, "curto");
  assert.equal(medirFala(gravacao(16, 0.004, 0.00005), TAXA).problema, "baixo");
  assert.equal(medirFala(gravacao(16, 1.6, 0.0005), TAXA).problema, "estourado");
  assert.equal(medirFala(gravacao(16, 0.1, 0.12), TAXA).problema, "barulho");
  assert.equal(medirFala(new Float32Array(0), TAXA).problema, "curto");
  assert.equal(medirFala(new Float32Array(TAXA * 16), TAXA).problema, "baixo");
});
test("ruído leve passa, mas pede limpeza", () => {
  const m = medirFala(gravacao(16, 0.3, 0.03), TAXA);
  assert.equal(m.problema, null);
  assert.equal(m.ruido, true);
});
