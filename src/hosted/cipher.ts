import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Cifra curta (AES-256-GCM) para guardar o link do conector e mostrá-lo de novo no painel.
 * A chave sai do PANEL_SECRET; sem ele, nada é cifrado e o link só aparece na hora em que é gerado.
 * Formato: v1.<iv>.<tag>.<dados>, tudo em base64url.
 */
export class Cipher {
  private readonly key: Buffer;
  constructor(secret: string) {
    this.key = createHash("sha256").update(`wvm-painel:${secret}`).digest();
  }

  seal(plain: string): string {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", this.key, iv);
    const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
    return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
  }

  open(sealed: string): string | undefined {
    const [v, iv, tag, data] = sealed.split(".");
    if (v !== "v1" || !iv || !tag || data === undefined) return undefined;
    try {
      const d = createDecipheriv("aes-256-gcm", this.key, Buffer.from(iv, "base64url"));
      d.setAuthTag(Buffer.from(tag, "base64url"));
      return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
    } catch {
      return undefined;
    }
  }
}
