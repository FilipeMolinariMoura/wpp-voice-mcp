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
import { cobrancaEmAberto, ehAssinaturaDoPlano } from "./asaas.js";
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
