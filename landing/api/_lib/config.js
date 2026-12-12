/**
 * Configuração das funções, lida só de variáveis de ambiente. Nenhuma chave fica no código.
 * Arquivos em api/ que começam com "_" não viram rota na Vercel: aqui ficam os módulos internos.
 */

export const URLS_ASAAS = {
  sandbox: "https://api-sandbox.asaas.com/v3",
  production: "https://api.asaas.com/v3",
};

export const DESCRICAO_PLANO = "whatsapp-voice-mcp · Plano Hospedado (mensal)";
/** Prefixo do externalReference das assinaturas criadas por este checkout. */
export const PREFIXO_REFERENCIA = "wvm:hospedado:";

function texto(env, nome) {
  const v = env[nome];
  return typeof v === "string" ? v.trim() : "";
}

export function lerConfig(env = process.env) {
  const ambiente = texto(env, "ASAAS_ENV") === "production" ? "production" : "sandbox";
  const valorBruto = texto(env, "PLAN_VALUE") || "49.90";
  const valor = Math.round(Number(valorBruto.replace(",", ".")) * 100) / 100;
  if (!Number.isFinite(valor) || valor <= 0 || valor > 10000) {
    throw new Error(`PLAN_VALUE inválido: "${valorBruto}". Use um número como 49.90.`);
  }

  let siteUrl = texto(env, "SITE_URL").replace(/\/+$/, "");
  let origemSite = "";
  if (siteUrl) {
    try {
      origemSite = new URL(siteUrl).origin;
    } catch {
      throw new Error(`SITE_URL inválida: "${siteUrl}". Use algo como https://seudominio.com.br`);
    }
  }

  const timeout = Number(texto(env, "PROVISIONING_TIMEOUT_MS") || 4000);

  return {
    ambiente,
    // ASAAS_BASE_URL só existe para testes locais com um Asaas de mentira (scripts/dev.mjs --mock).
    asaasBaseUrl: texto(env, "ASAAS_BASE_URL") || URLS_ASAAS[ambiente],
    asaasApiKey: texto(env, "ASAAS_API_KEY"),
    webhookToken: texto(env, "ASAAS_WEBHOOK_TOKEN"),
    siteUrl,
    origemSite,
    valorPlano: valor,
    usarCallback: texto(env, "ASAAS_CALLBACK") === "true",
    processarTodosEventos: texto(env, "ASAAS_PROCESSAR_TODOS") === "true",
    linksDoPlano: texto(env, "ASAAS_LINKS_DO_PLANO").split(",").map((x) => x.trim()).filter(Boolean),
    provisionamentoUrl: texto(env, "PROVISIONING_WEBHOOK_URL"),
    provisionamentoSegredo: texto(env, "PROVISIONING_SECRET"),
    provisionamentoTimeoutMs: Number.isFinite(timeout) && timeout > 0 ? Math.min(timeout, 9000) : 4000,
    redisUrl: (texto(env, "UPSTASH_REDIS_REST_URL") || texto(env, "KV_REST_API_URL")).replace(/\/+$/, ""),
    redisToken: texto(env, "UPSTASH_REDIS_REST_TOKEN") || texto(env, "KV_REST_API_TOKEN"),
    // Servidor próprio (uma instância): estado num arquivo JSON, por exemplo /data/estado.json.
    arquivoEstado: texto(env, "ESTADO_ARQUIVO"),
  };
}
