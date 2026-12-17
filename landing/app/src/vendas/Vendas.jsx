// Peças de venda que atravessam a página: a faixa de chamada entre seções e a barra fixa do celular.
// Todas levam ao pagamento (LINKS.assinar).
import { useEffect, useState } from "react";
import { LINKS, PLANO } from "../site.js";
import { BotaoMetal, Seta } from "./BotaoMetal.jsx";

export function FaixaAssinar({ titulo, texto }) {
  return (
    <section className="faixa-assinar" aria-label="Assinar">
      <div className="faixa-assinar-caixa">
        <div className="faixa-assinar-texto">
          <h2>{titulo}</h2>
          <p>{texto}</p>
        </div>
        <div className="faixa-assinar-acao">
          <BotaoMetal href={LINKS.assinar} tamanho="lg">
            Assinar por {PLANO.por}
            {PLANO.periodo} <Seta />
          </BotaoMetal>
          <span>
            de <s>{PLANO.de}</s> · cancela quando quiser · Pix, boleto ou cartão
          </span>
        </div>
      </div>
    </section>
  );
}

// Aparece no celular depois do hero e some quando um bloco de preço já está na tela.
export function BarraAssinar() {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const hero = document.querySelector(".revenueos-for-subscription-root .hero-copy");
    const precos = [...document.querySelectorAll(".pricing-call-to-action-root, .revenueos-closing-call-to-root, .faixa-assinar, .footer-root")];
    const naTela = new Set();
    let heroVisivel = true;
    const atualizar = () => setVisivel(!heroVisivel && naTela.size === 0);
    const observador = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (e.target === hero) heroVisivel = e.isIntersecting;
        else if (e.isIntersecting) naTela.add(e.target);
        else naTela.delete(e.target);
      }
      atualizar();
    });
    if (hero) observador.observe(hero);
    else heroVisivel = false;
    precos.forEach((p) => observador.observe(p));
    return () => observador.disconnect();
  }, []);

  return (
    <div className={`barra-assinar${visivel ? " visivel" : ""}`} aria-hidden={!visivel}>
      <div className="barra-assinar-preco">
        <span>
          {PLANO.nome} · de <s>{PLANO.de}</s>
        </span>
        <strong>
          {PLANO.por}
          <small>{PLANO.periodo}</small>
        </strong>
      </div>
      <BotaoMetal href={LINKS.assinar} tamanho="sm" tabIndex={visivel ? 0 : -1}>
        Assinar <Seta />
      </BotaoMetal>
    </div>
  );
}
