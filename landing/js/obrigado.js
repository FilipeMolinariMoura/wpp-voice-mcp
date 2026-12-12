// Página de obrigado.
//  - Quando a fatura foi mandada por e-mail (?fatura=email), mostra o aviso.
//  - Prazo de ativação e link do Prisma vêm de config.js.
const params = new URLSearchParams(window.location.search);
if (params.get("fatura") === "email") {
  const email = document.getElementById("obrigado-fatura-email");
  if (email) email.hidden = false;
}

const config = window.WVM_CONFIG || {};
const prazo = config.PRAZO_ATIVACAO_HORAS;
if (prazo !== undefined && prazo !== null && String(prazo).trim() !== "") {
  document.querySelectorAll("[data-prazo]").forEach((el) => (el.textContent = String(prazo)));
}
try {
  const u = new URL(config.PRISMA_URL || "");
  if (u.protocol === "https:") document.querySelectorAll("[data-prisma]").forEach((a) => (a.href = u.href));
} catch {
  /* mantém o link escrito no HTML */
}
