import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cnpjValido,
  cpfValido,
  documentoValido,
  emailValido,
  mascararDocumento,
  mascararTelefone,
  nomeValido,
  normalizarTelefone,
  validarAssinatura,
} from "../js/validacao.js";

test("CPF: aceita válidos com e sem pontuação", () => {
  assert.equal(cpfValido("529.982.247-25"), true);
  assert.equal(cpfValido("52998224725"), true);
  assert.equal(cpfValido("168.995.350-09"), true);
});

test("CPF: recusa dígito errado, repetidos e tamanho errado", () => {
  assert.equal(cpfValido("529.982.247-24"), false);
  assert.equal(cpfValido("111.111.111-11"), false);
  assert.equal(cpfValido("000.000.000-00"), false);
  assert.equal(cpfValido("5299822472"), false);
  assert.equal(cpfValido(""), false);
  assert.equal(cpfValido(null), false);
});

test("CNPJ numérico: aceita válido, recusa inválido", () => {
  assert.equal(cnpjValido("11.222.333/0001-81"), true);
  assert.equal(cnpjValido("11222333000181"), true);
  assert.equal(cnpjValido("11.222.333/0001-80"), false);
  assert.equal(cnpjValido("00.000.000/0000-00"), false);
  assert.equal(cnpjValido("11.222.333/0001"), false);
});

test("CNPJ alfanumérico (Receita, julho de 2026): exemplo oficial", () => {
  assert.equal(cnpjValido("12.ABC.345/01DE-35"), true);
  assert.equal(cnpjValido("12abc34501de35"), true, "minúsculas são normalizadas");
  assert.equal(cnpjValido("12.ABC.345/01DE-36"), false);
  assert.equal(cnpjValido("12.ABC.345/01DE-3A"), false, "dígitos verificadores são sempre números");
});

test("documentoValido devolve tipo e valor limpo", () => {
  assert.deepEqual(documentoValido("529.982.247-25"), { tipo: "cpf", valor: "52998224725" });
  assert.deepEqual(documentoValido("11.222.333/0001-81"), { tipo: "cnpj", valor: "11222333000181" });
  assert.deepEqual(documentoValido("12.abc.345/01de-35"), { tipo: "cnpj", valor: "12ABC34501DE35" });
  assert.equal(documentoValido("123"), null);
  assert.equal(documentoValido("5299822472A"), null);
});

test("telefone: normaliza formatos comuns para DDD + número", () => {
  for (const entrada of ["(11) 91234-5678", "11912345678", "+55 11 91234-5678", "5511912345678", "011 91234-5678", "0 11 9 1234 5678"]) {
    assert.equal(normalizarTelefone(entrada)?.nacional, "11912345678", entrada);
  }
  const fixo = normalizarTelefone("(21) 3456-7890");
  assert.equal(fixo.nacional, "2134567890");
  assert.equal(fixo.celular, false);
  assert.equal(normalizarTelefone("(11) 91234-5678").e164, "+5511912345678");
});

test("telefone: recusa DDD inexistente, celular sem 9 e tamanhos errados", () => {
  assert.equal(normalizarTelefone("(20) 91234-5678"), null);
  assert.equal(normalizarTelefone("(10) 3456-7890"), null);
  assert.equal(normalizarTelefone("(11) 81234-5678"), null);
  assert.equal(normalizarTelefone("(11) 1234-5678"), null);
  assert.equal(normalizarTelefone("1234"), null);
  assert.equal(normalizarTelefone(""), null);
});

test("e-mail e nome", () => {
  assert.equal(emailValido("ana@exemplo.com.br"), true);
  assert.equal(emailValido("ana@exemplo"), false);
  assert.equal(emailValido("ana exemplo@x.com"), false);
  assert.equal(nomeValido("Ana Paula Souza"), true);
  assert.equal(nomeValido("João D'Ávila"), true);
  assert.equal(nomeValido("Ana"), false);
  assert.equal(nomeValido("Ana 123"), false);
  assert.equal(nomeValido("<script> x"), false);
});

const corpoBom = {
  nome: "  Ana   Paula Souza ",
  email: "Ana@Exemplo.com.br ",
  cpfCnpj: "529.982.247-25",
  telefone: "(11) 91234-5678",
  aceite: true,
  site: "",
};

test("validarAssinatura: corpo bom sai limpo", () => {
  const v = validarAssinatura(corpoBom);
  assert.equal(v.ok, true);
  assert.deepEqual(v.dados, {
    nome: "Ana Paula Souza",
    email: "ana@exemplo.com.br",
    cpfCnpj: "52998224725",
    tipoDocumento: "cpf",
    telefone: "11912345678",
  });
});

test("validarAssinatura: aponta cada campo com problema", () => {
  const v = validarAssinatura({ nome: "A", email: "x", cpfCnpj: "1", telefone: "2", aceite: false });
  assert.equal(v.ok, false);
  assert.deepEqual(Object.keys(v.erros).sort(), ["aceite", "cpfCnpj", "email", "nome", "telefone"]);
});

test("validarAssinatura: aceite precisa ser explícito", () => {
  assert.equal(validarAssinatura({ ...corpoBom, aceite: undefined }).ok, false);
  assert.equal(validarAssinatura({ ...corpoBom, aceite: "false" }).ok, false);
  assert.equal(validarAssinatura({ ...corpoBom, aceite: "on" }).ok, true);
});

test("validarAssinatura: campo-armadilha preenchido marca robô", () => {
  const v = validarAssinatura({ ...corpoBom, site: "http://spam" });
  assert.equal(v.ok, false);
  assert.equal(v.robo, true);
});

test("validarAssinatura: corpo que não é objeto", () => {
  assert.equal(validarAssinatura(null).ok, false);
  assert.equal(validarAssinatura("oi").ok, false);
});

test("máscaras", () => {
  assert.equal(mascararDocumento("52998224725"), "529.982.247-25");
  assert.equal(mascararDocumento("11222333000181"), "11.222.333/0001-81");
  assert.equal(mascararDocumento("12abc34501de35"), "12.ABC.345/01DE-35");
  assert.equal(mascararTelefone("11912345678"), "(11) 91234-5678");
  assert.equal(mascararTelefone("2134567890"), "(21) 3456-7890");
  assert.equal(mascararTelefone("11"), "(11");
});
