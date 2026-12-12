/** Preenche {nome} e {primeiro_nome} num modelo de mensagem. Nada de variação automática de texto. */
export function fillTemplate(template: string, vars: { nome?: string }): string {
  const nome = (vars.nome ?? "").trim();
  const primeiro = nome.split(/\s+/)[0] ?? "";
  return template
    .replace(/\{primeiro_nome\}/gi, primeiro)
    .replace(/\{nome\}/gi, primeiro || nome)
    .replace(/\{nome_completo\}/gi, nome)
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([,.!?])/g, "$1")
    .trim();
}

export function hasPlaceholders(template: string): boolean {
  return /\{(nome|primeiro_nome|nome_completo)\}/i.test(template);
}
