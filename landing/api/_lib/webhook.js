/**
 * A lógica do webhook do Asaas, separada do HTTP para ser testada sem rede.
 *
 * Regras da documentação do Asaas que guiam o desenho:
 *  - O token configurado no webhook chega no cabeçalho `asaas-access-token`.
 *  - A entrega é "pelo menos uma vez": o mesmo evento pode chegar de novo. O `id` do evento é a
 *    chave de idempotência.
 *  - Responder 200 rápido. Falhas seguidas (15) pausam a fila daquele webhook.
 *  - Campos novos podem aparecer a qualquer momento: ignorar o que não conhece.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { DESCRICAO_PLANO, PREFIXO_REFERENCIA } from "./config.js";

/** Compara o token recebido com o esperado em tempo constante (inclusive quando os tamanhos diferem). */
export function tokenConfere(recebido, esperado) {
  if (typeof esperado !== "string" || esperado.length === 0) return false;
  if (typeof recebido !== "string" || recebido.length === 0) return false;
  const a = createHash("sha256").update(recebido, "utf8").digest();
  const b = createHash("sha256").update(esperado, "utf8").digest();
  return timingSafeEqual(a, b);
}

/** O que cada evento significa para a conta. Eventos fora da lista são aceitos e ignorados. */
export const ACAO_POR_EVENTO = {
  PAYMENT_CONFIRMED: "ativar",
  PAYMENT_RECEIVED: "ativar",
  PAYMENT_OVERDUE: "atrasar",
  PAYMENT_REFUNDED: "desativar",
  PAYMENT_CHARGEBACK_REQUESTED: "desativar",
  SUBSCRIPTION_DELETED: "desativar",
  SUBSCRIPTION_INACTIVATED: "desativar",
};

export const STATUS_POR_ACAO = { ativar: "ativa", atrasar: "em_atraso", desativar: "inativa" };

const TTL_EVENTO_SEG = 60 * 60 * 24 * 30; // 30 dias: bem mais que a janela de reenvio do Asaas
const TTL_PROCESSANDO_SEG = 120;

export function eventoValido(e) {
  return Boolean(e && typeof e === "object" && typeof e.id === "string" && e.id.length > 0 && e.id.length <= 200 && typeof e.event === "string");
}

/** Os dados que importam, venha o evento de cobrança (payment) ou de assinatura (subscription). */
export function resumirEvento(e) {
  const p = e.payment && typeof e.payment === "object" ? e.payment : null;
  const s = e.subscription && typeof e.subscription === "object" ? e.subscription : null;
  return {
    id: e.id,
    evento: e.event,
    ocorridoEm: typeof e.dateCreated === "string" ? e.dateCreated : null,
    clienteId: p?.customer || s?.customer || null,
    assinaturaId: p?.subscription || s?.id || null,
    referencia: p?.externalReference || s?.externalReference || null,
    descricao: p?.description || s?.description || null,
    linkPagamento: typeof p?.paymentLink === "string" ? p.paymentLink : null,
    pagamento: p ? { id: p.id ?? null, valor: p.value ?? null, status: p.status ?? null, vencimento: p.dueDate ?? null, invoiceUrl: p.invoiceUrl ?? null } : null,
    valorAssinatura: s?.value ?? null,
  };
}

/**
 * O evento é deste produto? A conta do Asaas pode cobrar outras coisas também, e o webhook recebe
 * tudo. Vale qualquer um destes sinais: externalReference com o nosso prefixo, a descrição do
 * plano, ou uma assinatura que /api/assinar criou e guardou.
 */
export async function eventoDoPlano(resumo, { armazenamento, processarTodos = false, linksDoPlano = [] }) {
  if (processarTodos) return Boolean(resumo.assinaturaId || resumo.clienteId);
  if (!resumo.assinaturaId) return false; // cobrança avulsa, não é de assinatura
  // Link de pagamento recorrente criado no painel: a cobrança traz o id do link (paymentLink).
  // Guardamos a assinatura para reconhecer as próximas mensalidades, que podem vir sem o link.
  if (resumo.linkPagamento && linksDoPlano.includes(resumo.linkPagamento)) {
    await armazenamento.set(`assinatura:${resumo.assinaturaId}`, { origem: "link", link: resumo.linkPagamento });
    return true;
  }
  if (typeof resumo.referencia === "string" && resumo.referencia.startsWith(PREFIXO_REFERENCIA)) return true;
  if (typeof resumo.descricao === "string" && resumo.descricao.includes(DESCRICAO_PLANO)) return true;
  return Boolean(await armazenamento.get(`assinatura:${resumo.assinaturaId}`));
}

const DATA_ASAAS = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/;
/** true se `a` é estritamente anterior a `b` (datas do Asaas, "AAAA-MM-DD HH:MM:SS"). */
export function anterior(a, b) {
  if (!DATA_ASAAS.test(a || "") || !DATA_ASAAS.test(b || "")) return false;
  return a.slice(0, 19).replace("T", " ") < b.slice(0, 19).replace("T", " ");
}

/**
 * Processa um evento já autenticado. Devolve { status, corpo } para a resposta HTTP.
 *
 * deps:
 *  - armazenamento: get/set/setNX/del
 *  - enviar(evento): o gancho de provisionamento (lança erro se falhar)
 *  - enriquecer(clienteId): opcional, devolve { nome, email, telefone } do cliente no Asaas
 *  - processarTodos: ignora o filtro de produto
 */
export async function processarEvento(e, deps) {
  const { armazenamento, enviar, enriquecer, processarTodos = false, linksDoPlano = [], log = console } = deps;
  if (!eventoValido(e)) return { status: 400, corpo: { ok: false, erro: "evento inválido" } };

  const acao = ACAO_POR_EVENTO[e.event];
  if (!acao) return { status: 200, corpo: { ok: true, ignorado: "evento sem ação" } };

  const resumo = resumirEvento(e);
  if (!(await eventoDoPlano(resumo, { armazenamento, processarTodos, linksDoPlano }))) {
    return { status: 200, corpo: { ok: true, ignorado: "não é deste produto" } };
  }

  const chaveEvento = `evento:${e.id}`;
  const novo = await armazenamento.setNX(chaveEvento, "processando", TTL_PROCESSANDO_SEG);
  if (!novo) return { status: 200, corpo: { ok: true, duplicado: true } };

  try {
    const status = STATUS_POR_ACAO[acao];
    const chaveConta = `conta:${resumo.clienteId || resumo.assinaturaId}`;
    const anteriorEstado = await armazenamento.get(chaveConta);

    // Eventos podem chegar fora de ordem: um evento mais velho não desfaz um estado mais novo.
    if (anteriorEstado?.ocorridoEm && resumo.ocorridoEm && anterior(resumo.ocorridoEm, anteriorEstado.ocorridoEm)) {
      await armazenamento.set(chaveEvento, "feito", TTL_EVENTO_SEG);
      return { status: 200, corpo: { ok: true, ignorado: "evento antigo" } };
    }

    // CONFIRMED e depois RECEIVED da mesma cobrança: o estado não muda, o gancho não dispara de novo.
    const mesmoEstado =
      anteriorEstado?.status === status &&
      anteriorEstado?.assinaturaId === resumo.assinaturaId &&
      (resumo.pagamento ? anteriorEstado?.pagamentoId === resumo.pagamento.id : true);

    const estado = {
      status,
      clienteId: resumo.clienteId,
      assinaturaId: resumo.assinaturaId,
      pagamentoId: resumo.pagamento?.id ?? anteriorEstado?.pagamentoId ?? null,
      ocorridoEm: resumo.ocorridoEm,
      ultimoEvento: e.event,
    };

    let provisionamento = "sem mudança";
    if (!mesmoEstado) {
      let cliente = { asaasId: resumo.clienteId };
      if (acao === "ativar" && enriquecer && resumo.clienteId) {
        try {
          cliente = { asaasId: resumo.clienteId, ...(await enriquecer(resumo.clienteId)) };
        } catch (err) {
          log.warn?.(`[webhook] não deu para ler o cliente ${resumo.clienteId}: ${err.message}`);
        }
      }
      const r = await enviar({
        versao: 1,
        id: e.id,
        evento: e.event,
        acao,
        status,
        ocorridoEm: resumo.ocorridoEm,
        cliente,
        assinatura: { id: resumo.assinaturaId, valor: resumo.valorAssinatura },
        pagamento: resumo.pagamento,
      });
      provisionamento = r && r.enviado === false ? "desligado" : "enviado";
    }

    await armazenamento.set(chaveConta, estado);
    await armazenamento.set(chaveEvento, "feito", TTL_EVENTO_SEG);
    return { status: 200, corpo: { ok: true, acao, status, provisionamento } };
  } catch (err) {
    // Solta a trava para o reenvio do Asaas conseguir processar de novo.
    await armazenamento.del(chaveEvento).catch(() => {});
    log.error?.(`[webhook] falha ao processar ${e.event} ${e.id}: ${err.message}`);
    return { status: 502, corpo: { ok: false, erro: "falha ao processar, o Asaas vai reenviar" } };
  }
}
