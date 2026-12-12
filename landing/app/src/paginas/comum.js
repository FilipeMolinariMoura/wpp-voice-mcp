// Nas páginas internas, links "#planos" do menu e do rodapé apontam para a home.
export function ligarAncorasDaHome() {
  document.addEventListener("click", (e) => {
    const a = e.target instanceof Element ? e.target.closest('a[href^="#"]') : null;
    if (!a) return;
    const hash = a.getAttribute("href");
    if (hash.length > 1 && !document.getElementById(hash.slice(1))) {
      e.preventDefault();
      window.location.href = `/${hash}`;
    }
  });
}
