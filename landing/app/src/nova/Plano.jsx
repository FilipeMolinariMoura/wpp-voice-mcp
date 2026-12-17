// O preço e tudo o que vem nele. Os limites saem de site.js, iguais aos do servidor.
import { LIMITES, LINKS, PLANO } from "../site.js";
import { BotaoMetal, Seta } from "../vendas/BotaoMetal.jsx";
import { Pagamentos } from "../vendas/Confianca.jsx";

const INCLUI = ["Leitura e resumo de conversas sem limite próprio", "Transcrição de áudios, fotos e PDFs", "Agenda com convite e lembrete", "Funciona no Claude, no ChatGPT e em outros assistentes", "Servidor, atualização e suporte por nossa conta"];
const Ok = () => (
  <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 10.5 4 4 8-9" /></svg>
);

export function Plano() {
  return (
    <section className="nv-plano" id="planos" aria-labelledby="nv-plano-titulo">
      <div className="nv-largura">
        <div className="nv-plano-caixa">
          <div className="nv-plano-preco">
            <h2 id="nv-plano-titulo">Um plano, tudo dentro.</h2>
            <p className="nv-valor"><s>{PLANO.de}</s><strong>{PLANO.por}</strong><span>{PLANO.periodo}</span></p>
            <BotaoMetal href={LINKS.assinar} tamanho="lg" largo>Assinar agora <Seta /></BotaoMetal>
            <p className="nv-plano-garantia">Não gostou em 7 dias? Devolvemos tudo. Depois disso, cancele quando quiser.</p>
            <Pagamentos />
          </div>
          <div className="nv-plano-lista">
            <ul className="nv-limites">
              {LIMITES.map((l) => (
                <li key={l.rotulo}><span>{l.rotulo}<small>{l.detalhe}</small></span><b>{l.valor}</b></li>
              ))}
            </ul>
            <ul className="nv-inclui">{INCLUI.map((t) => <li key={t}><Ok />{t}</li>)}</ul>
          </div>
        </div>
      </div>
    </section>
  );
}
