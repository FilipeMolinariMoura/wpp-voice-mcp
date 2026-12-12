/**
 * O fluxo de assinatura, separado do HTTP para ser testado com um Asaas de mentira.
 *
 *  1. Acha o cliente pelo CPF/CNPJ. Só reaproveita se o e-mail bater: assim ninguém pendura uma
 *     assinatura no cadastro de outra pessoa digitando o CPF dela (o Asaas aceita duplicados).
 *  2. Se esse cliente já tem uma assinatura ativa deste plano, não cria outra (clique duplo,
 *     voltar do navegador): devolve a fatura em aberto, ou avisa que já está tudo pago.
 *  3. Cria a assinatura mensal com billingType UNDEFINED: quem escolhe Pix, boleto ou cartão é a
 *     pessoa, na própria página da fatura do Asaas. Primeiro vencimento hoje (horário de Brasília).
 *  4. Busca a primeira cobrança gerada e devolve o invoiceUrl para o navegador abrir.
 */
import { randomUUID } from "node:crypto";
import { STATUS_PAGO, cobrancaEmAberto, ehAssinaturaDoPlano, temCobrancaPaga } from "./asaas.js";
import { DESCRICAO_PLANO, PREFIXO_REFERENCIA } from "./config.js";
import { hojeEm } from "./datas.js";

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

export async function assinar(dados, { asaas, config, armazenamento, hoje = hojeEm(), esperas = [0, 400, 900, 1600] }) {
  // 1. cliente
  const lista = await asaas.listarClientesPorDocumento(dados.cpfCnpj);
  const existentes = Array.isArray(lista?.data) ? lista.data.filter((c) => !c.deleted) : [];
  let cliente = existentes.find((c) => String(c.email || "").toLowerCase() === dados.email);
  if (!cliente) {
    cliente = await asaas.criarCliente({
      name: dados.nome,
      cpfCnpj: dados.cpfCnpj,
      email: dados.email,
      mobilePhone: dados.telefone,
      externalReference: `wvm:cliente:${randomUUID()}`,
      notificationDisabled: false,
    });
  }

  // 2. assinatura que já existe
  const assinaturas = await asaas.listarAssinaturasDoCliente(cliente.id);
  const doPlano = (Array.isArray(assinaturas?.data) ? assinaturas.data : []).filter((s) => ehAssinaturaDoPlano(s, PREFIXO_REFERENCIA));
  for (const s of doPlano) {
    const aberta = cobrancaEmAberto(await asaas.listarCobrancasDaAssinatura(s.id));
    if (aberta) return { tipo: "fatura", invoiceUrl: aberta.invoiceUrl, assinaturaId: s.id, reaproveitada: true };
  }
  if (doPlano.length > 0) return { tipo: "ja-assinante", assinaturaId: doPlano[0].id };

  // 3. nova assinatura
  const corpo = {
    customer: cliente.id,
    billingType: "UNDEFINED",
    value: config.valorPlano,
    nextDueDate: hoje,
    cycle: "MONTHLY",
    description: DESCRICAO_PLANO,
    externalReference: `${PREFIXO_REFERENCIA}${randomUUID()}`,
  };
  if (config.usarCallback && config.siteUrl) {
    corpo.callback = { successUrl: `${config.siteUrl}/obrigado.html`, autoRedirect: true };
  }
  const assinatura = await asaas.criarAssinatura(corpo);
  await armazenamento.set(`assinatura:${assinatura.id}`, { clienteId: cliente.id, criadaEm: new Date().toISOString() }, 60 * 60 * 24 * 400);

  // 4. a primeira fatura (o Asaas costuma gerar na hora; se atrasar, tenta de novo um pouco)
  for (const ms of esperas) {
    if (ms) await espera(ms);
    const aberta = cobrancaEmAberto(await asaas.listarCobrancasDaAssinatura(assinatura.id));
    if (aberta) return { tipo: "fatura", invoiceUrl: aberta.invoiceUrl, assinaturaId: assinatura.id, reaproveitada: false };
  }
  return { tipo: "fatura-por-email", assinaturaId: assinatura.id };
}

/**
 * Checkout próprio (página /assinar): a pessoa escolhe a forma de pagamento na nossa tela.
 *
 *  - PIX: assinatura com billingType PIX; devolve o QR Code e o copia e cola da primeira cobrança.
 *  - BOLETO: devolve o link do boleto e a linha digitável.
 *  - CREDIT_CARD: assinatura com os dados do cartão; o Asaas cobra a primeira mensalidade na hora e
 *    guarda o cartão para as próximas. Os dados do cartão só passam por aqui a caminho do Asaas:
 *    não são guardados nem aparecem em log.
 *
 * Assinatura deste plano que nunca foi paga (a pessoa voltou e trocou de forma, por exemplo) é
 * removida antes de criar a nova, para não deixar cobranças duplicadas. Se já houve pagamento,
 * a pessoa já é assinante e nada é criado.
 */
export async function assinarCom(dados, { asaas, config, armazenamento, ip, hoje = hojeEm(), esperas = [0, 400, 900, 1600, 2500] }) {
  const forma = dados.forma;

  // 1. cliente
  const lista = await asaas.listarClientesPorDocumento(dados.cpfCnpj);
  const existentes = Array.isArray(lista?.data) ? lista.data.filter((c) => !c.deleted) : [];
  let cliente = existentes.find((c) => String(c.email || "").toLowerCase() === dados.email);
  if (!cliente) {
    cliente = await asaas.criarCliente({
      name: dados.nome,
      cpfCnpj: dados.cpfCnpj,
      email: dados.email,
      mobilePhone: dados.telefone,
      externalReference: `wvm:cliente:${randomUUID()}`,
      notificationDisabled: false,
    });
  }

  // 2. assinaturas deste plano que já existem
  const assinaturas = await asaas.listarAssinaturasDoCliente(cliente.id);
  const doPlano = (Array.isArray(assinaturas?.data) ? assinaturas.data : []).filter((s) => ehAssinaturaDoPlano(s, PREFIXO_REFERENCIA));
  for (const s of doPlano) {
    const cobrancas = await asaas.listarCobrancasDaAssinatura(s.id);
    if (temCobrancaPaga(cobrancas)) return { tipo: "ja-assinante", assinaturaId: s.id };
    const aberta = cobrancaEmAberto(cobrancas);
    if (forma !== "CREDIT_CARD" && s.billingType === forma && aberta) {
      return await finalizar(forma, aberta, { asaas, assinaturaId: s.id });
    }
    await asaas.removerAssinatura(s.id);
  }

  // 3. nova assinatura
  const corpo = {
    customer: cliente.id,
    billingType: forma,
    value: config.valorPlano,
    nextDueDate: hoje,
    cycle: "MONTHLY",
    description: DESCRICAO_PLANO,
    externalReference: `${PREFIXO_REFERENCIA}${randomUUID()}`,
  };
  if (forma === "CREDIT_CARD") {
    const c = dados.cartao;
    corpo.creditCard = { holderName: c.titular, number: c.numero, expiryMonth: c.mes, expiryYear: c.ano, ccv: c.cvv };
    corpo.creditCardHolderInfo = {
      name: dados.nome,
      email: dados.email,
      cpfCnpj: dados.cpfCnpj,
      postalCode: c.cep,
      addressNumber: c.numeroEndereco,
      phone: dados.telefone,
      mobilePhone: dados.telefone,
    };
    corpo.remoteIp = ip;
  }
  const assinatura = await asaas.criarAssinatura(corpo);
  await armazenamento.set(`assinatura:${assinatura.id}`, { clienteId: cliente.id, forma, criadaEm: new Date().toISOString() }, 60 * 60 * 24 * 400);

  // 4. a primeira cobrança (o Asaas costuma gerar na hora; se atrasar, tenta de novo um pouco)
  for (const ms of esperas) {
    if (ms) await espera(ms);
    const cobrancas = await asaas.listarCobrancasDaAssinatura(assinatura.id);
    const dadosCobr = Array.isArray(cobrancas?.data) ? cobrancas.data.filter((p) => !p.deleted) : [];
    const primeira = dadosCobr.sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0];
    if (primeira) return await finalizar(forma, primeira, { asaas, assinaturaId: assinatura.id });
  }
  return { tipo: forma === "CREDIT_CARD" ? "analise" : "fatura-por-email", assinaturaId: assinatura.id };
}

async function finalizar(forma, cobranca, { asaas, assinaturaId }) {
  const base = { assinaturaId, pagamentoId: cobranca.id, valor: cobranca.value ?? null, vencimento: cobranca.dueDate ?? null };
  if (STATUS_PAGO.has(cobranca.status)) return { tipo: "pago", ...base };
  if (forma === "CREDIT_CARD") return { tipo: "analise", ...base };
  if (forma === "PIX") {
    const qr = await asaas.qrCodePix(cobranca.id);
    return { tipo: "pix", ...base, qrCode: qr?.encodedImage || null, copiaCola: qr?.payload || null, expiraEm: qr?.expirationDate || null, invoiceUrl: cobranca.invoiceUrl || null };
  }
  let linha = null;
  try {
    linha = (await asaas.linhaDigitavel(cobranca.id))?.identificationField || null;
  } catch {
    // A linha às vezes leva alguns segundos para existir; o PDF do boleto já resolve.
  }
  return { tipo: "boleto", ...base, boletoUrl: cobranca.bankSlipUrl || cobranca.invoiceUrl || null, linha };
}
