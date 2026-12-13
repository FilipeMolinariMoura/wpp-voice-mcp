/**
 * POST /api/cancelar-assinatura
 * Chamado só pelo servidor do conector, quando o cliente cancela no painel. O corpo vem assinado com
 * o PROVISIONING_SECRET (o mesmo cabeçalho X-WVM-Signature do provisionamento). Remove a assinatura
 * no Asaas; o Asaas avisa o webhook (SUBSCRIPTION_DELETED) e o conector é desligado por ali.
 */
import { criarClienteAsaas } from "./_lib/asaas.js";
import { lerConfig } from "./_lib/config.js";
import { json } from "./_lib/http.js";
import { verificarAssinatura } from "./_lib/provisionamento.js";

export async function tratarCancelamento(request, { env = process.env, fetchImpl = fetch } = {}) {
  if (request.method !== "POST") return json({ ok: false }, 405, { Allow: "POST" });
  let config;
  try {
    config = lerConfig(env);
  } catch {
    return json({ ok: false }, 503);
  }
  if (!config.provisionamentoSegredo || !config.asaasApiKey) return json({ ok: false }, 404);

  const corpo = await request.text();
  if (corpo.length > 8000) return json({ ok: false }, 413);
  if (!verificarAssinatura(corpo, request.headers.get("x-wvm-signature"), config.provisionamentoSegredo)) {
    return json({ ok: false }, 401);
  }
  let dados;
  try {
    dados = JSON.parse(corpo);
  } catch {
    return json({ ok: false }, 400);
  }
  const id = typeof dados?.assinaturaId === "string" ? dados.assinaturaId : "";
  if (!/^sub_[A-Za-z0-9]+$/.test(id)) return json({ ok: false, erro: "assinatura inválida" }, 400);

  const asaas = criarClienteAsaas({ baseUrl: config.asaasBaseUrl, apiKey: config.asaasApiKey, fetchImpl, timeoutMs: 8000 });
  try {
    await asaas.removerAssinatura(id);
  } catch (err) {
    // Já removida conta como sucesso: o cliente quer o mesmo resultado.
    if (err?.status !== 404) {
      console.error(`[cancelar] ${err.message}`);
      return json({ ok: false }, 502);
    }
  }
  console.log(`[cancelar] assinatura ${id.slice(0, 8)}… cancelada pelo painel`);
  return json({ ok: true });
}

export default {
  fetch: (request) => tratarCancelamento(request),
};
