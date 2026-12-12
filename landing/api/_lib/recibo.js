/**
 * Recibo da cobrança: deixa a página /assinar perguntar "já pagou?" sem expor o status de qualquer
 * cobrança da conta. O servidor assina o id da cobrança com HMAC e só responde a quem tem a
 * assinatura certa. A chave vem da chave do Asaas (derivada, nunca ela mesma).
 */
import { createHmac, timingSafeEqual } from "node:crypto";

function chave(config) {
  return createHmac("sha256", "wvm:recibo:v1").update(config.asaasApiKey || "").digest();
}

export function assinarRecibo(pagamentoId, config) {
  return createHmac("sha256", chave(config)).update(String(pagamentoId)).digest("base64url");
}

export function reciboConfere(pagamentoId, recibo, config) {
  if (!config.asaasApiKey || typeof pagamentoId !== "string" || typeof recibo !== "string") return false;
  if (!/^pay_[A-Za-z0-9]{1,64}$/.test(pagamentoId) || recibo.length > 100) return false;
  const a = Buffer.from(assinarRecibo(pagamentoId, config));
  const b = Buffer.from(recibo);
  return a.length === b.length && timingSafeEqual(a, b);
}
