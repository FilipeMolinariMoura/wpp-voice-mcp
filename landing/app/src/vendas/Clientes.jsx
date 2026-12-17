// Quem confia: as marcas onde roda tecnologia do Filipe, cada uma na cor dela, com o nicho. Há clientes e
// projetos próprios, e nenhum é "assinante do conector": o texto não pode dizer isso. Sem depoimento nem número.
import { CLIENTES } from "../site.js";

const MARCAS = CLIENTES.filter((c) => c.fundo);
const MEIO = Math.ceil(MARCAS.length / 2);
// A segunda fileira começa pela outra metade: a mesma marca não aparece em cima e embaixo ao mesmo tempo.
const FILEIRAS = [MARCAS, [...MARCAS.slice(MEIO), ...MARCAS.slice(0, MEIO)]];

function Cartoes({ marcas, copia = false }) {
  return (
    <ul aria-hidden={copia || undefined} className={copia ? "cl-copia" : undefined}>
      {marcas.map((c) => (
        <li key={c.nome}>
          <span className="cl-painel" style={{ background: c.fundo }}>
            {c.logo ? (
              <img src={c.logo} alt="" width={c.largura} height={c.altura} decoding="async" />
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
        {FILEIRAS.map((marcas, i) => (
          <div key={i} className={"cl-trilho" + (i ? " cl-volta" : "")} aria-hidden={i ? true : undefined}>
            <Cartoes marcas={marcas} />
            <Cartoes marcas={marcas} copia />
          </div>
        ))}
      </div>
    </section>
  );
}
