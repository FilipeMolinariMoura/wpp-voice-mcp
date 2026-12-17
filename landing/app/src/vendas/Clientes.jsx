// Quem confia: as marcas onde roda tecnologia do Filipe, com o nicho. Há clientes e projetos próprios, e nenhum é
// "assinante do conector": o texto não pode dizer isso. Sem depoimento nem número.
// Duas faixas finas, em sentidos opostos. Cada trilho tem a lista duas vezes e anda metade da própria largura.
import { CLIENTES } from "../site.js";

const MARCAS = CLIENTES.filter((c) => c.fundo);
const MEIO = Math.ceil(MARCAS.length / 2);
// A segunda faixa começa pela outra metade: a mesma marca não aparece em cima e embaixo ao mesmo tempo.
const FAIXAS = [MARCAS, [...MARCAS.slice(MEIO), ...MARCAS.slice(0, MEIO)]];

function Lista({ marcas, copia = false }) {
  return (
    <ul aria-hidden={copia || undefined}>
      {marcas.map((c) => (
        <li key={c.nome}>
          <span className="cl-painel" style={{ background: c.fundo }}>
            {c.logo ? <img src={c.logo} alt="" width={c.largura} height={c.altura} decoding="async" /> : <span className="cl-nome" aria-hidden="true">{c.escrito?.[0] ?? c.nome}</span>}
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
    <section className="cl" id="clientes" aria-labelledby="cl-titulo">
      <h2 id="cl-titulo">Negócios de todo ramo confiam no nosso trabalho</h2>
      <div className="cl-janela">
        {FAIXAS.map((marcas, i) => (
          <div key={i} className={"cl-trilho" + (i ? " volta" : "")} aria-hidden={i ? true : undefined}>
            <Lista marcas={marcas} />
            <Lista marcas={marcas} copia />
          </div>
        ))}
      </div>
    </section>
  );
}
