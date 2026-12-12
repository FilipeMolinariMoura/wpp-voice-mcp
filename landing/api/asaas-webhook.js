/**
 * POST /api/asaas-webhook
 * Recebe os eventos do Asaas. Confere o cabeçalho `asaas-access-token` contra
 * ASAAS_WEBHOOK_TOKEN (comparação em tempo constante), ignora repetidos pelo id do evento e
 * atualiza o estado da conta:
 *   PAYMENT_CONFIRMED / PAYMENT_RECEIVED                 -> ativa
 *   PAYMENT_OVERDUE                                      -> em_atraso
 *   SUBSCRIPTION_DELETED / SUBSCRIPTION_INACTIVATED /
 *   PAYMENT_REFUNDED / PAYMENT_CHARGEBACK_REQUESTED      -> inativa
 * A cada mudança, chama o gancho de provisionamento (PROVISIONING_WEBHOOK_URL, opcional).
 */
import { obterArmazenamento } from "./_lib/armazenamento.js";
import { criarClienteAsaas } from "./_lib/asaas.js";
import { lerConfig } from "./_lib/config.js";
import { json, lerJson } from "./_lib/http.js";
import { enviarProvisionamento } from "./_lib/provisionamento.js";
import { processarEvento, tokenConfere } from "./_lib/webhook.js";

export async function tratarWebhook(request, { env = process.env, fetchImpl = fetch, armazenamento: armInjetado } = {}) {
  if (request.method !== "POST") return json({ ok: false }, 405, { Allow: "POST" });

  let config;
  try {
    config = lerConfig(env);
  } catch (err) {
    console.error(`[webhook] configuração: ${err.message}`);
    return json({ ok: false }, 500);
  }

  if (!config.webhookToken) {
    console.error("[webhook] ASAAS_WEBHOOK_TOKEN não configurado: recusando tudo.");
    return json({ ok: false }, 401);
  }
  if (!tokenConfere(request.headers.get("asaas-access-token"), config.webhookToken)) {
    return json({ ok: false }, 401);
  }

  let evento;
  try {
    evento = await lerJson(request, 256 * 1024);
  } catch (err) {
    return json({ ok: false, erro: err.mensagem }, err.status || 400);
  }

  const armazenamento = armInjetado || obterArmazenamento(config);
  const asaas = config.asaasApiKey ? criarClienteAsaas({ baseUrl: config.asaasBaseUrl, apiKey: config.asaasApiKey, fetchImpl, timeoutMs: 2500 }) : null;

  const r = await processarEvento(evento, {
    armazenamento,
    processarTodos: config.processarTodosEventos,
    linksDoPlano: config.linksDoPlano,
    enviar: (dados) => enviarProvisionamento(dados, config, fetchImpl),
    enriquecer: asaas
      ? async (id) => {
          const c = await asaas.obterCliente(id);
          return { nome: c?.name ?? null, email: c?.email ?? null, telefone: c?.mobilePhone || c?.phone || null };
        }
      : null,
  });
  return json(r.corpo, r.status);
}

export default {
  fetch: (request) => tratarWebhook(request),
};
