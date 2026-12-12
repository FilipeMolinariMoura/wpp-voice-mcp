import { createHash, randomBytes } from "node:crypto";

/** Id curto e legível para o usuário falar ("r-7f3a9c"). */
export function shortId(prefix: string, bytes = 3): string {
  return `${prefix}-${randomBytes(bytes).toString("hex")}`;
}

export function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}
