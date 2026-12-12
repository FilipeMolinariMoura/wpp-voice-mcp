/** Data de hoje (AAAA-MM-DD) num fuso, por padrão o de São Paulo, que é o que o Asaas usa. */
export function hojeEm(fuso = "America/Sao_Paulo", agora = new Date()) {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: fuso, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(agora)
      .map((p) => [p.type, p.value]),
  );
  return `${partes.year}-${partes.month}-${partes.day}`;
}
