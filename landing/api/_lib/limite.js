/**
 * Limite de tentativas por IP em janela fixa. Usa o armazenamento (memória ou Redis), então com
 * Redis o limite vale para todas as instâncias; sem ele, por instância.
 */
export const LIMITE_ASSINAR = { maximo: 5, janelaSeg: 600 };
/** Tentativas por CPF/CNPJ no checkout próprio (cartão recusado, troca de forma de pagamento). */
export const LIMITE_DOCUMENTO = { maximo: 6, janelaSeg: 3600 };
/** Consultas de status de pagamento (a página pergunta a cada poucos segundos durante o Pix). */
export const LIMITE_STATUS = { maximo: 400, janelaSeg: 600 };

export async function verificarLimite(armazenamento, chave, { maximo, janelaSeg }, agora = Date.now()) {
  const janela = Math.floor(agora / (janelaSeg * 1000));
  const n = await armazenamento.incr(`rl:${chave}:${janela}`, janelaSeg);
  const reiniciaEm = (janela + 1) * janelaSeg * 1000;
  return { permitido: n <= maximo, usados: n, restantes: Math.max(0, maximo - n), tentarEmSeg: Math.ceil((reiniciaEm - agora) / 1000) };
}
