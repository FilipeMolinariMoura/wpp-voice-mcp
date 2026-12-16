// Quem confia: as marcas que trabalham com o criador do conector, cada uma na cor dela, com o nicho.
// São clientes do trabalho do Filipe, não assinantes do conector: o texto diz isso. Sem depoimento nem número.
import { CLIENTES } from "../site.js";

const COM_LOGO = CLIENTES.filter((c) => c.logo);

function Cartoes({ copia = false }) {
  return (
    <ul aria-hidden={copia || undefined} className={copia ? "cl-copia" : undefined}>
      {COM_LOGO.map((c) => (
        <li key={c.nome}>
          <span className="cl-painel" style={{ background: c.fundo }}>
            <img src={c.logo} alt="" width={c.largura} height={c.altura} loading="lazy" decoding="async" />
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
        <h2 id="cl-titulo">Empresas que confiam no nosso trabalho</h2>
        <p>Clientes de quem criou o WhatsApp Voice, cada um no seu ramo.</p>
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
