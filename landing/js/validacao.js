/**
 * Validação dos dados do checkout. Módulo puro (sem DOM, sem Node): o navegador usa para dar
 * retorno na hora e a função /api/assinar usa de novo no servidor, que é quem decide.
 *
 * CPF e CNPJ conferem os dígitos verificadores. O CNPJ aceita o formato alfanumérico da Receita
 * Federal (em vigor desde julho de 2026): os 12 primeiros caracteres podem ter letras, os 2
 * últimos são sempre dígitos, e cada caractere vale o código ASCII menos 48.
 */

/** Só os dígitos de um texto. */
export function soDigitos(valor) {
  return String(valor ?? "").replace(/\D+/g, "");
}

/** CPF ou CNPJ sem pontuação e em caixa alta (letras só fazem sentido no CNPJ alfanumérico). */
export function limparDocumento(valor) {
  return String(valor ?? "")
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "");
}

export function cpfValido(valor) {
  const cpf = soDigitos(valor);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const dv = (base) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (base.length + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  const d1 = dv(cpf.slice(0, 9));
  const d2 = dv(cpf.slice(0, 10));
  return d1 === Number(cpf[9]) && d2 === Number(cpf[10]);
}

const PESOS_CNPJ_1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const PESOS_CNPJ_2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

export function cnpjValido(valor) {
  const cnpj = limparDocumento(valor);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(cnpj)) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;
  const dv = (base, pesos) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += (base.charCodeAt(i) - 48) * pesos[i];
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const d1 = dv(cnpj.slice(0, 12), PESOS_CNPJ_1);
  const d2 = dv(cnpj.slice(0, 13), PESOS_CNPJ_2);
  return d1 === Number(cnpj[12]) && d2 === Number(cnpj[13]);
}

/**
 * Confere CPF (11 dígitos) ou CNPJ (14 caracteres). Devolve o tipo e o valor limpo, pronto para o
 * Asaas, ou null quando não é válido.
 */
export function documentoValido(valor) {
  const limpo = limparDocumento(valor);
  if (limpo.length === 11 && /^\d+$/.test(limpo)) return cpfValido(limpo) ? { tipo: "cpf", valor: limpo } : null;
  if (limpo.length === 14) return cnpjValido(limpo) ? { tipo: "cnpj", valor: limpo } : null;
  return null;
}

// DDDs em uso no Brasil (Anatel).
const DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49,
  51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92,
  93, 94, 95, 96, 97, 98, 99,
]);

/**
 * Normaliza um telefone brasileiro para DDD + número, só dígitos (o formato que o Asaas espera em
 * mobilePhone). Aceita "+55 (11) 91234-5678", "011912345678", "5511912345678" e afins.
 * Devolve { ddd, numero, nacional, e164, celular } ou null.
 */
export function normalizarTelefone(valor) {
  let d = soDigitos(valor);
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  else if ((d.length === 11 || d.length === 12) && d.startsWith("0")) d = d.slice(1);
  if (d.length !== 10 && d.length !== 11) return null;
  const ddd = Number(d.slice(0, 2));
  if (!DDDS.has(ddd)) return null;
  const numero = d.slice(2);
  // Celular tem 9 dígitos começando com 9; fixo tem 8 dígitos começando de 2 a 5.
  if (numero.length === 9 && numero[0] !== "9") return null;
  if (numero.length === 8 && !/^[2-5]/.test(numero)) return null;
  return { ddd: String(ddd), numero, nacional: d, e164: `+55${d}`, celular: numero.length === 9 };
}

export function emailValido(valor) {
  const e = String(valor ?? "").trim();
  if (e.length < 6 || e.length > 254) return false;
  return /^[^\s@"'<>()[\],;:]+@[^\s@"'<>()[\],;:]+\.[A-Za-z]{2,}$/.test(e);
}

/** Nome completo: pelo menos duas palavras, só letras, espaços, apóstrofo, ponto e hífen. */
export function nomeValido(valor) {
  const n = String(valor ?? "").trim().replace(/\s+/g, " ");
  if (n.length < 5 || n.length > 100) return false;
  if (!/^[\p{L}][\p{L}' .-]*$/u.test(n)) return false;
  return n.split(" ").filter((p) => p.replace(/[.'-]/g, "").length > 0).length >= 2;
}

/**
 * Valida o corpo inteiro do checkout. Devolve { ok: true, dados } com os valores limpos, ou
 * { ok: false, erros } com uma mensagem por campo (as mesmas que o formulário mostra).
 * O campo "site" é a armadilha para robôs: gente de verdade nunca o vê nem preenche.
 */
export function validarAssinatura(corpo) {
  const c = corpo && typeof corpo === "object" ? corpo : {};
  const erros = {};

  if (typeof c.site === "string" && c.site.trim() !== "") return { ok: false, robo: true, erros: { geral: "Não foi possível concluir." } };

  const nome = String(c.nome ?? "").trim().replace(/\s+/g, " ");
  if (!nomeValido(nome)) erros.nome = "Escreva seu nome completo, do jeito que está no documento.";

  const email = String(c.email ?? "").trim().toLowerCase();
  if (!emailValido(email)) erros.email = "Confira o e-mail. É para ele que vai a fatura.";

  const documento = documentoValido(c.cpfCnpj);
  if (!documento) erros.cpfCnpj = "CPF ou CNPJ inválido. Confira os números.";

  const telefone = normalizarTelefone(c.telefone);
  if (!telefone) erros.telefone = "Informe o WhatsApp com DDD, por exemplo (11) 91234-5678.";

  if (c.aceite !== true && c.aceite !== "true" && c.aceite !== "on") erros.aceite = "Para seguir, aceite os termos e a política de privacidade.";

  // Forma de pagamento: sem ela, vale o fluxo antigo (fatura do Asaas, a pessoa escolhe lá).
  let forma = null;
  if (c.forma !== undefined && c.forma !== null && c.forma !== "") {
    forma = String(c.forma).toUpperCase();
    if (!FORMAS.includes(forma)) erros.forma = "Escolha Pix, cartão ou boleto.";
  }

  let cartao = null;
  if (forma === "CREDIT_CARD") {
    const v = validarCartao(c.cartao);
    Object.assign(erros, v.erros);
    cartao = v.cartao;
  }

  if (Object.keys(erros).length > 0) return { ok: false, erros };
  const dados = { nome, email, cpfCnpj: documento.valor, tipoDocumento: documento.tipo, telefone: telefone.nacional };
  if (forma) dados.forma = forma;
  if (cartao) dados.cartao = cartao;
  return { ok: true, dados };
}

export const FORMAS = ["PIX", "CREDIT_CARD", "BOLETO"];

/** Algoritmo de Luhn: confere o último dígito do cartão. */
export function luhnValido(numero) {
  const d = soDigitos(numero);
  if (d.length < 13 || d.length > 19) return false;
  let soma = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    soma += n;
  }
  return soma % 10 === 0;
}

/** Bandeira pelo começo do número. Só para mostrar e ajustar o CVV; quem decide é o Asaas. */
export function bandeiraDoCartao(numero) {
  const d = soDigitos(numero);
  if (/^(4011|4312|4389|4514|4576|5041|5066|5067|509|6277|6362|6363|650|6516|6550)/.test(d)) return "elo";
  if (/^(606282|3841)/.test(d)) return "hipercard";
  if (/^3[47]/.test(d)) return "amex";
  if (/^4/.test(d)) return "visa";
  if (/^(5[1-5]|2(2[2-9]|[3-6]\d|7[01]|720))/.test(d)) return "mastercard";
  if (/^3(0[0-5]|[68])/.test(d)) return "diners";
  return null;
}

/** Validade MM/AA ou MM/AAAA, ainda não vencida no mês atual. */
export function validadeDoCartao(valor, agora = new Date()) {
  const m = String(valor ?? "").replace(/\s+/g, "").match(/^(\d{1,2})\/?(\d{2}|\d{4})$/);
  if (!m) return null;
  const mes = Number(m[1]);
  let ano = Number(m[2]);
  if (ano < 100) ano += 2000;
  if (mes < 1 || mes > 12) return null;
  const fim = new Date(ano, mes, 0, 23, 59, 59);
  if (fim < agora || ano > agora.getFullYear() + 20) return null;
  return { mes: String(mes).padStart(2, "0"), ano: String(ano) };
}

export function cepValido(valor) {
  return /^\d{8}$/.test(soDigitos(valor)) && !/^0{8}$/.test(soDigitos(valor));
}

/**
 * Valida os dados do cartão. Devolve { erros, cartao } com os valores limpos. Nada daqui é
 * guardado: o servidor repassa direto ao Asaas e descarta.
 */
export function validarCartao(entrada, agora = new Date()) {
  const c = entrada && typeof entrada === "object" ? entrada : {};
  const erros = {};
  const numero = soDigitos(c.numero);
  if (!luhnValido(numero)) erros.numero = "Número do cartão inválido. Confira os dígitos.";
  const titular = String(c.titular ?? "").trim().replace(/\s+/g, " ").toUpperCase();
  if (titular.length < 3 || titular.length > 60 || !/^[\p{L}' .-]+$/u.test(titular)) erros.titular = "Escreva o nome como está no cartão.";
  const validade = validadeDoCartao(c.validade, agora);
  if (!validade) erros.validade = "Validade inválida. Use MM/AA.";
  const cvv = soDigitos(c.cvv);
  const tamanhoCvv = bandeiraDoCartao(numero) === "amex" ? 4 : 3;
  if (cvv.length !== tamanhoCvv) erros.cvv = `O código tem ${tamanhoCvv} dígitos, no verso do cartão.`;
  const cep = soDigitos(c.cep);
  if (!cepValido(cep)) erros.cep = "CEP inválido. São 8 números.";
  const numeroEndereco = String(c.numeroEndereco ?? "").trim();
  if (!numeroEndereco || numeroEndereco.length > 10) erros.numeroEndereco = "Informe o número do endereço (ou S/N).";
  if (Object.keys(erros).length > 0) return { erros, cartao: null };
  return { erros, cartao: { numero, titular, mes: validade.mes, ano: validade.ano, cvv, cep, numeroEndereco } };
}

export function mascararCartao(valor) {
  const d = soDigitos(valor).slice(0, 19);
  if (bandeiraDoCartao(d) === "amex") return d.replace(/^(\d{4})(\d{0,6})(\d{0,5}).*/, (_, a, b, c) => [a, b, c].filter(Boolean).join(" "));
  return d.replace(/(\d{4})(?=\d)/g, "$1 ");
}

export function mascararValidade(valor) {
  const d = soDigitos(valor).slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}

export function mascararCep(valor) {
  const d = soDigitos(valor).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/** Máscaras para o formulário (só aparência; o servidor valida o valor limpo). */
export function mascararDocumento(valor) {
  const v = limparDocumento(valor).slice(0, 14);
  if (v.length <= 11 && /^\d*$/.test(v)) {
    return v
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
  }
  return v
    .replace(/^(\w{2})(\w)/, "$1.$2")
    .replace(/^(\w{2})\.(\w{3})(\w)/, "$1.$2.$3")
    .replace(/\.(\w{3})(\w)/, ".$1/$2")
    .replace(/\/(\w{4})(\w)/, "/$1-$2");
}

export function mascararTelefone(valor) {
  const d = soDigitos(valor).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
