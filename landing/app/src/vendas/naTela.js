import { useEffect, useState } from "react";

/* Diz se o elemento está na tela: animação que depende de relógio só roda quando alguém está vendo. */
export function useNaTela(ref, margem = "0px") {
  const [visivel, setVisivel] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const o = new IntersectionObserver(([e]) => setVisivel(e.isIntersecting), { rootMargin: margem });
    o.observe(ref.current);
    return () => o.disconnect();
  }, [ref, margem]);
  return visivel;
}

/* Pausa as animações de CSS dos blocos que estão longe da tela (regra [data-longe] em vendas.css).
   O topo fica de fora porque o menu fixo mora nele. */
export function pausarBlocosLonge(raiz) {
  const o = new IntersectionObserver((l) => l.forEach((e) => e.target.toggleAttribute("data-longe", !e.isIntersecting)), {
    rootMargin: "150px 0px",
  });
  [...raiz.children].slice(1).forEach((b) => o.observe(b));
  return () => o.disconnect();
}
