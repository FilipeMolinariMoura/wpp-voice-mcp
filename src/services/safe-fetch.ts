import { lookup as dnsLookup } from "node:dns";
import { isIP, type LookupFunction } from "node:net";
import http from "node:http";
import https from "node:https";
import { UserFacingError } from "../errors.js";

/**
 * Busca de URL no servidor com proteção contra SSRF: só http/https, bloqueio de
 * endereços privados, locais e de metadados de nuvem (verificado no momento da
 * conexão, o que barra DNS rebinding), redirecionamentos conferidos um a um e
 * limite de tamanho.
 */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number) as [number, number];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6 === "::" || v6 === "::1") return true;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v6);
  if (mapped) return isPrivateAddress(mapped[1]!);
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v6) || v6.startsWith("64:ff9b:") || v6.startsWith("2001:db8");
}

const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 4);
    const list = addresses as unknown as { address: string; family: number }[];
    const bad = list.find((a) => isPrivateAddress(a.address));
    if (bad || !list.length) {
      return callback(new Error("endereço bloqueado (rede interna)") as NodeJS.ErrnoException, "", 4);
    }
    if ((options as { all?: boolean }).all)
      return (callback as unknown as (e: null, a: typeof list) => void)(null, list);
    callback(null, list[0]!.address, list[0]!.family);
  });
};

export interface FetchedDoc {
  url: string;
  contentType: string;
  data: Buffer;
}

export async function safeFetch(
  rawUrl: string,
  maxBytes: number,
  timeoutMs = 20_000,
  redirects = 3,
): Promise<FetchedDoc> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new UserFacingError("URL inválida.", "url_invalida");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw new UserFacingError("Só aceito links http ou https.", "url_invalida");
  if (url.username || url.password) throw new UserFacingError("Link com usuário e senha não é aceito.", "url_invalida");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) && isPrivateAddress(host))
    throw new UserFacingError("Esse endereço é de rede interna e foi bloqueado.", "url_bloqueada");
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host))
    throw new UserFacingError("Esse endereço é de rede interna e foi bloqueado.", "url_bloqueada");

  return new Promise<FetchedDoc>((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.request(
      url,
      {
        method: "GET",
        lookup: safeLookup,
        timeout: timeoutMs,
        headers: {
          "user-agent": "whatsapp-voice-mcp/1.0 (+base de conhecimento)",
          accept: "text/html,text/plain,application/pdf;q=0.9,*/*;q=0.5",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirects <= 0) return reject(new UserFacingError("Redirecionamentos demais.", "url_invalida"));
          const next = new URL(res.headers.location, url).toString();
          return resolve(safeFetch(next, maxBytes, timeoutMs, redirects - 1));
        }
        if (status < 200 || status >= 300) {
          res.resume();
          return reject(new UserFacingError(`O site respondeu ${status}.`, "url_erro"));
        }
        const declared = Number(res.headers["content-length"] ?? 0);
        if (declared > maxBytes) {
          res.destroy();
          return reject(
            new UserFacingError(`Arquivo grande demais (limite de ${Math.round(maxBytes / 1e6)} MB).`, "url_grande"),
          );
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > maxBytes) {
            res.destroy();
            reject(
              new UserFacingError(`Arquivo grande demais (limite de ${Math.round(maxBytes / 1e6)} MB).`, "url_grande"),
            );
          } else chunks.push(c);
        });
        res.on("end", () =>
          resolve({
            url: url.toString(),
            contentType: String(res.headers["content-type"] ?? ""),
            data: Buffer.concat(chunks),
          }),
        );
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("tempo esgotado")));
    req.on("error", (e) =>
      reject(
        e instanceof UserFacingError ? e : new UserFacingError(`Não consegui abrir o link: ${e.message}`, "url_erro"),
      ),
    );
    req.end();
  });
}
