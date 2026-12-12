#!/usr/bin/env node
/**
 * Troca o marcador SEU_DOMINIO pelo domínio real nas tags de compartilhamento (Open Graph),
 * no canonical, no robots.txt e no sitemap.xml.
 *
 *   node scripts/definir-dominio.mjs https://seudominio.com.br
 */
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(fileURLToPath(new URL("..", import.meta.url)));
const entrada = process.argv[2];
let url;
try {
  url = new URL(entrada);
  if (url.protocol !== "https:") throw new Error();
} catch {
  console.error("Uso: node scripts/definir-dominio.mjs https://seudominio.com.br");
  process.exit(1);
}
const host = url.host;
const arquivos = ["index.html", "robots.txt", "sitemap.xml"];
for (const nome of arquivos) {
  const caminho = join(RAIZ, nome);
  const antes = await readFile(caminho, "utf8");
  const depois = antes.replaceAll("SEU_DOMINIO", host);
  if (antes !== depois) {
    await writeFile(caminho, depois);
    console.log(`${nome}: domínio definido como ${host}`);
  }
}
