import { ASSISTENTES, LINKS } from '../../site.js';

// Oito assistentes na mesma grade 4 x 2 dos logos da captura. Ordem pensada para caber nas colunas.
const escolhidos = ['Claude', 'ChatGPT', 'Gemini', 'Cursor', 'Perplexity', 'GitHub Copilot', 'Windsurf', 'LM Studio'];
const assistentes = escolhidos.map(nome => ASSISTENTES.find(a => a.nome === nome)).filter(Boolean);

// Ícone genérico de linha para marca sem ícone próprio (nunca um logo improvisado).
function IconeGenerico() {
  return <svg className="logo generic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" /><path d="M8 12h.01M12 12h.01M16 12h.01" /></svg>;
}

function Publisher({ item }) {
  return (
    <span className="publisher assistant" role="listitem">
      <span className="logo-wrap">
        {item.icone ? <img className="logo" src={item.icone} alt="" aria-hidden="true" /> : <IconeGenerico />}
        <span className="name">{item.nome}</span>
      </span>
    </span>
  );
}

export default function App() {
  return (
    <div className="section-main">
      <section className="trusted" aria-labelledby="trusted-heading">
        <div className="trusted-inner">
          <div className="intro">
            <h2 id="trusted-heading">Funciona com o <span>assistente</span>{' '}<br />que você já usa todo dia</h2>
            <a className="reviews" href={LINKS.github} target="_blank" rel="noopener noreferrer">
              <svg className="reviews-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m16 18 6-6-6-6M8 6l-6 6 6 6" /></svg>
              <span>Código aberto · MIT · 38 ações</span>
            </a>
          </div>
          <div className="publishers" role="list" aria-label="Assistentes compatíveis">
            {assistentes.map(item => <Publisher key={item.nome} item={item} />)}
          </div>
        </div>
      </section>
    </div>
  );
}
