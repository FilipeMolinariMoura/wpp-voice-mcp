/**
 * O gancho de provisionamento: quando uma conta muda de estado (ativa, em atraso, inativa), a
 * função avisa uma URL sua (n8n, Make, um servidor seu) com um JSON assinado. É ali que você
 * automatiza criar a instância do WhatsApp, mandar o e-mail de boas-vindas ou pausar a conta.
 *
 * Assinatura no estilo do Stripe, para o receptor conferir origem e evitar repetição:
 *   X-WVM-Signature: t=<unix segundos>,v1=<hex de HMAC-SHA256(PROVISIONING_SECRET, `${t}.${corpo}`)>
 * O receptor recalcula o HMAC sobre o corpo cru, compara em tempo constante e recusa t com mais de
 * 5 minutos de diferença.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export function assinarCorpo(corpo, segredo, t = Math.floor(Date.now() / 1000)) {
  const v1 = createHmac("sha256", segredo).update(`${t}.${corpo}`).digest("hex");
  return `t=${t},v1=${v1}`;
}

/** Para o lado que recebe (e para os testes): confere a assinatura e a janela de tempo. */
export function verificarAssinatura(corpo, cabecalho, segredo, { toleranciaSeg = 300, agora = Math.floor(Date.now() / 1000) } = {}) {
  if (typeof cabecalho !== "string" || !segredo) return false;
  const partes = Object.fromEntries(
    cabecalho.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const t = Number(partes.t);
  if (!Number.isInteger(t) || !/^[0-9a-f]{64}$/.test(partes.v1 || "")) return false;
  if (Math.abs(agora - t) > toleranciaSeg) return false;
  const esperado = createHmac("sha256", segredo).update(`${t}.${corpo}`).digest();
  return timingSafeEqual(esperado, Buffer.from(partes.v1, "hex"));
}

/**
 * Envia o evento. Sem PROVISIONING_WEBHOOK_URL, não faz nada e conta como sucesso.
 * Lança erro se o destino não responder 2xx dentro do tempo.
 */
export async function enviarProvisionamento(evento, config, fetchImpl = fetch) {
  if (!config.provisionamentoUrl) return { enviado: false, motivo: "sem-url" };
  if (!config.provisionamentoSegredo) throw new Error("PROVISIONING_WEBHOOK_URL definida sem PROVISIONING_SECRET.");
  const corpo = JSON.stringify(evento);
  const r = await fetchImpl(config.provisionamentoUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "whatsapp-voice-mcp-site/1.0",
      "X-WVM-Event-Id": evento.id,
      "X-WVM-Signature": assinarCorpo(corpo, config.provisionamentoSegredo),
    },
    body: corpo,
    signal: AbortSignal.timeout(config.provisionamentoTimeoutMs),
  });
  if (!r.ok) throw new Error(`Provisionamento respondeu ${r.status}`);
  return { enviado: true };
}
