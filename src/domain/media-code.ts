import { createHash } from "node:crypto";

/** Código curto e estável para uma mídia (#abc123), a partir da instância e do id da mensagem. */
export function mediaCode(instance: string, messageId: string): string {
  return "#" + createHash("sha1").update(`${instance}:${messageId}`).digest("hex").slice(0, 6);
}

export function parseMediaCode(input: string): string | null {
  const m = /#?([0-9a-f]{6})\b/i.exec(input.trim());
  return m ? `#${m[1]!.toLowerCase()}` : null;
}
