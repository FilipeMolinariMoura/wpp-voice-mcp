/**
 * GET /api/pagamento?id=pay_...&r=<recibo>
 * A página /assinar pergunta se o Pix (ou boleto) já foi pago. Só responde a quem tem o recibo
 * que o próprio /api/assinar entregou, e só diz { pago, status }.
 */
import { obterArmazenamento } from "./_lib/armazenamento.js";
import { STATUS_PAGO, criarClienteAsaas } from "./_lib/asaas.js";
import { lerConfig } from "./_lib/config.js";
import { ipDe, json } from "./_lib/http.js";
import { LIMITE_STATUS, verificarLimite } from "./_lib/limite.js";
import { reciboConfere } from "./_lib/recibo.js";

export async function tratarPagamento(request, { env = process.env, fetchImpl = fetch, armazenamento: armInjetado } = {}) {
  let config;
  try {
    config = lerConfig(env);
  } catch {
    return json({ ok: false }, 503);
  }
  if (request.method !== "GET") return json({ ok: false }, 405, { Allow: "GET" });

  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  const recibo = url.searchParams.get("r") || "";
  if (!reciboConfere(id, recibo, config)) return json({ ok: false }, 404);

  const armazenamento = armInjetado || obterArmazenamento(config);
  try {
    const limite = await verificarLimite(armazenamento, `status:${ipDe(request)}`, LIMITE_STATUS);
    if (!limite.permitido) return json({ ok: false }, 429, { "Retry-After": String(limite.tentarEmSeg) });
  } catch {
    // sem limite se o armazenamento falhar
  }

  try {
    const asaas = criarClienteAsaas({ baseUrl: config.asaasBaseUrl, apiKey: config.asaasApiKey, fetchImpl });
    const p = await asaas.obterCobranca(id);
    return json({ ok: true, pago: STATUS_PAGO.has(p?.status), status: p?.status || null });
  } catch (err) {
    console.warn(`[pagamento] ${err.message}`);
    return json({ ok: false }, 502);
  }
}

export default {
  fetch: (request) => tratarPagamento(request),
};
