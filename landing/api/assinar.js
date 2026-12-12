/**
 * POST /api/assinar
 * Recebe { nome, email, cpfCnpj, telefone, aceite, site } do formulário, valida, cria (ou
 * reaproveita) o cliente e a assinatura mensal no Asaas e devolve { ok, invoiceUrl } para o
 * navegador abrir a fatura, onde a pessoa escolhe Pix, boleto ou cartão.
 *
 * Proteções: CORS só para o SITE_URL, limite de 5 tentativas por IP a cada 10 minutos,
 * campo-armadilha "site" para robôs, corpo de no máximo 16 KB e validação completa no servidor.
 */
import { validarAssinatura } from "../js/validacao.js";
import { obterArmazenamento } from "./_lib/armazenamento.js";
import { ErroAsaas, criarClienteAsaas } from "./_lib/asaas.js";
import { assinar } from "./_lib/checkout.js";
import { lerConfig } from "./_lib/config.js";
import { cabecalhosCors, ipDe, json, lerJson, origemPermitida } from "./_lib/http.js";
import { LIMITE_ASSINAR, verificarLimite } from "./_lib/limite.js";

export async function tratarAssinar(request, { env = process.env, fetchImpl = fetch, armazenamento: armInjetado } = {}) {
  let config;
  try {
    config = lerConfig(env);
  } catch (err) {
    console.error(`[assinar] configuração: ${err.message}`);
    return json({ ok: false, erro: "Checkout fora do ar. Tente de novo mais tarde." }, 503);
  }

  const origem = request.headers.get("origin");
  const cors = cabecalhosCors(origem, config);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: origemPermitida(origem, config) ? 204 : 403, headers: cors });
  }
  if (request.method !== "POST") {
    return json({ ok: false, erro: "Método não permitido." }, 405, { ...cors, Allow: "POST, OPTIONS" });
  }
  if (!origemPermitida(origem, config)) {
    return json({ ok: false, erro: "Origem não permitida." }, 403, cors);
  }

  const armazenamento = armInjetado || obterArmazenamento(config);

  try {
    const limite = await verificarLimite(armazenamento, `assinar:${ipDe(request)}`, LIMITE_ASSINAR);
    if (!limite.permitido) {
      return json(
        { ok: false, erro: "Muitas tentativas seguidas. Espere alguns minutos e tente de novo." },
        429,
        { ...cors, "Retry-After": String(limite.tentarEmSeg) },
      );
    }
  } catch (err) {
    // Se o Redis cair, o checkout continua: melhor vender sem limite do que não vender.
    console.warn(`[assinar] limite indisponível: ${err.message}`);
  }

  let corpo;
  try {
    corpo = await lerJson(request);
  } catch (err) {
    return json({ ok: false, erro: err.mensagem || "Pedido inválido." }, err.status || 400, cors);
  }

  const v = validarAssinatura(corpo);
  if (v.robo) {
    // Robô preencheu o campo escondido: resposta neutra, nada é criado.
    return json({ ok: true, redirect: "/obrigado.html" }, 200, cors);
  }
  if (!v.ok) return json({ ok: false, erros: v.erros }, 422, cors);

  if (!config.asaasApiKey) {
    console.error("[assinar] ASAAS_API_KEY não configurada.");
    return json({ ok: false, erro: "Checkout fora do ar. Tente de novo mais tarde." }, 503, cors);
  }

  try {
    const asaas = criarClienteAsaas({ baseUrl: config.asaasBaseUrl, apiKey: config.asaasApiKey, fetchImpl });
    const r = await assinar(v.dados, { asaas, config, armazenamento });
    if (r.tipo === "fatura") return json({ ok: true, invoiceUrl: r.invoiceUrl }, 200, cors);
    if (r.tipo === "ja-assinante") {
      return json({ ok: true, jaAssinante: true, mensagem: "Você já tem uma assinatura ativa com esses dados. Confira seu e-mail." }, 200, cors);
    }
    return json({ ok: true, redirect: "/obrigado.html?fatura=email" }, 200, cors);
  } catch (err) {
    if (err instanceof ErroAsaas && err.status === 400) {
      // Erro de dado (ex.: CPF que a Receita recusa). A descrição do Asaas ajuda a pessoa a corrigir.
      const descricao = err.erros.map((e) => e.description).filter(Boolean)[0];
      console.warn(`[assinar] Asaas recusou: ${err.message}`);
      return json({ ok: false, erro: descricao || "Não foi possível criar a assinatura com esses dados." }, 422, cors);
    }
    console.error(`[assinar] ${err.message}`);
    return json({ ok: false, erro: "Não conseguimos abrir o pagamento agora. Tente de novo em alguns minutos." }, 502, cors);
  }
}

export default {
  fetch: (request) => tratarAssinar(request),
};
