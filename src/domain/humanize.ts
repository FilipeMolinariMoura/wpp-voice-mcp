/**
 * Tempo de "digitando..." proporcional ao tamanho do texto, com um pouco de
 * variação, para o envio parecer o de uma pessoa e não o de um robô.
 */
export interface TypingOptions {
  msPerChar?: number;
  minMs?: number;
  maxMs?: number;
  jitter?: number;
}

export function typingDelayMs(text: string, opts: TypingOptions = {}, rng: () => number = Math.random): number {
  const { msPerChar = 55, minMs = 1200, maxMs = 9000, jitter = 0.2 } = opts;
  const base = Math.min(maxMs, Math.max(minMs, text.length * msPerChar));
  const factor = 1 + (rng() * 2 - 1) * jitter;
  return Math.round(Math.min(maxMs, Math.max(minMs, base * factor)));
}

/** Para áudio: o "gravando..." acompanha a duração aproximada da fala (~15 caracteres por segundo). */
export function recordingDelayMs(text: string, rng: () => number = Math.random): number {
  return typingDelayMs(text, { msPerChar: 65, minMs: 2000, maxMs: 12000, jitter: 0.15 }, rng);
}
