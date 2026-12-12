/**
 * Cliente mínimo da API v3 do Asaas, só com o que o checkout usa. Sem dependências: fetch nativo.
 *
 * Conferido na documentação oficial (docs.asaas.com, dezembro de 2026):
 *  - Autenticação pelo cabeçalho `access_token`; User-Agent obrigatório para contas novas.
 *  - Sandbox https://api-sandbox.asaas.com/v3 · Produção https://api.asaas.com/v3
 *  - GET  /customers?cpfCnpj=...          lista clientes (data, hasMore, totalCount)
 *  - POST /customers                       cria cliente (name, cpfCnpj, email, mobilePhone, externalReference)
 *  - GET  /customers/{id}                  um cliente
 *  - GET  /subscriptions?customer=...      assinaturas do cliente
 *  - POST /subscriptions                   cria assinatura (customer, billingType, value, nextDueDate, cycle...)
 *  - GET  /subscriptions/{id}/payments     cobranças já geradas da assinatura (com invoiceUrl)
 *  - DELETE /subscriptions/{id}            remove assinatura (só usamos nas que nunca foram pagas)
 *  - GET  /payments/{id}                   uma cobrança (status)
 *  - GET  /payments/{id}/pixQrCode         QR Code do Pix (encodedImage em base64, payload copia e cola)
 *  - GET  /payments/{id}/identificationField  linha digitável do boleto
 *  Assinatura com cartão: POST /subscriptions com billingType CREDIT_CARD, creditCard,
 *  creditCardHolderInfo e remoteIp. A primeira cobrança é feita na hora; recusada, nada é criado.
 * GET com corpo devolve 403 no Asaas, então GET nunca leva body.
 */

export class ErroAsaas extends Error {
  constructor(status, erros, mensagem) {
    super(mensagem || `Asaas respondeu ${status}`);
    this.name = "ErroAsaas";
    this.status = status;
    this.erros = erros || [];
  }
}

export function criarClienteAsaas({ baseUrl, apiKey, fetchImpl = fetch, timeoutMs = 8000 }) {
  if (!apiKey) throw new Error("ASAAS_API_KEY não configurada.");

  async function chamar(metodo, caminho, corpo) {
    const init = {
      method: metodo,
      headers: {
        access_token: apiKey,
        "User-Agent": "whatsapp-voice-mcp-site/1.0",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(timeoutMs),
    };
    if (corpo !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(corpo);
    }
    const r = await fetchImpl(`${baseUrl}${caminho}`, init);
    const texto = await r.text();
    let dados = null;
    try {
      dados = texto ? JSON.parse(texto) : null;
    } catch {
      dados = null;
    }
    if (!r.ok) {
      const erros = Array.isArray(dados?.errors) ? dados.errors : [];
      const descricao = erros.map((e) => e.description).filter(Boolean).join(" | ");
      throw new ErroAsaas(r.status, erros, `Asaas ${metodo} ${caminho.split("?")[0]} -> ${r.status}${descricao ? `: ${descricao}` : ""}`);
    }
    return dados;
  }

  const q = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")).toString();

  return {
    listarClientesPorDocumento: (cpfCnpj) => chamar("GET", `/customers?${q({ cpfCnpj, limit: 20 })}`),
    criarCliente: (dados) => chamar("POST", "/customers", dados),
    obterCliente: (id) => chamar("GET", `/customers/${encodeURIComponent(id)}`),
    listarAssinaturasDoCliente: (customer) => chamar("GET", `/subscriptions?${q({ customer, limit: 50 })}`),
    criarAssinatura: (dados) => chamar("POST", "/subscriptions", dados),
    listarCobrancasDaAssinatura: (id) => chamar("GET", `/subscriptions/${encodeURIComponent(id)}/payments`),
    removerAssinatura: (id) => chamar("DELETE", `/subscriptions/${encodeURIComponent(id)}`),
    obterCobranca: (id) => chamar("GET", `/payments/${encodeURIComponent(id)}`),
    qrCodePix: (id) => chamar("GET", `/payments/${encodeURIComponent(id)}/pixQrCode`),
    linhaDigitavel: (id) => chamar("GET", `/payments/${encodeURIComponent(id)}/identificationField`),
  };
}

export const STATUS_PAGO = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]);

/** Alguma cobrança da lista já foi paga? */
export function temCobrancaPaga(lista) {
  const dados = Array.isArray(lista?.data) ? lista.data : [];
  return dados.some((p) => !p.deleted && STATUS_PAGO.has(p.status));
}

/** A cobrança em aberto mais antiga (é a fatura que a pessoa precisa pagar agora). */
export function cobrancaEmAberto(lista) {
  const dados = Array.isArray(lista?.data) ? lista.data : [];
  return (
    dados
      .filter((p) => !p.deleted && (p.status === "PENDING" || p.status === "OVERDUE") && typeof p.invoiceUrl === "string")
      .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0] || null
  );
}

export function ehAssinaturaDoPlano(assinatura, prefixo) {
  return Boolean(
    assinatura &&
      !assinatura.deleted &&
      assinatura.status === "ACTIVE" &&
      typeof assinatura.externalReference === "string" &&
      assinatura.externalReference.startsWith(prefixo),
  );
}
