// Quem confia: as marcas onde roda tecnologia do Filipe, cada uma na cor dela, com o nicho. Há clientes e
// projetos próprios, e nenhum é "assinante do conector": o texto não pode dizer isso. Sem depoimento nem número.
import { CLIENTES } from "../site.js";

const NO_CARROSSEL = CLIENTES.filter((c) => c.fundo);

function Cartoes({ copia = false }) {
  return (
    <ul aria-hidden={copia || undefined} className={copia ? "cl-copia" : undefined}>
      {NO_CARROSSEL.map((c) => (
        <li key={c.nome}>
          <span className="cl-painel" style={{ background: c.fundo }}>
            {c.logo ? (
              <img src={c.logo} alt="" width={c.largura} height={c.altura} loading="lazy" decoding="async" />
            ) : (
              <span className="cl-nome" aria-hidden="true">
                {c.escrito?.[0] ?? c.nome}
                {c.escrito ? <em>{c.escrito[1]}</em> : null}
              </span>
            )}
          </span>
          <span className="cl-texto">
            <b>{c.nome}</b>
            <small>{c.nicho}</small>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Clientes() {
  return (
    <section className="cl" aria-labelledby="cl-titulo">
      <div className="cl-topo">
        <h2 id="cl-titulo">Negócios de todo ramo confiam no nosso trabalho</h2>
        <p>Da ótica ao restaurante, da saúde à importação: em cada um deles roda tecnologia nossa.</p>
      </div>
      <div className="cl-janela">
        <div className="cl-trilho">
          <Cartoes />
          <Cartoes copia />
        </div>
      </div>
    </section>
  );
}
