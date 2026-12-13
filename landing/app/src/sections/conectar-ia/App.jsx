// "Conectar no Claude / no ChatGPT": título grande, um celular com o conector em uso no Claude e dois botões.
// Enquanto o conector não está nos diretórios oficiais do Claude e do ChatGPT, cada botão abre o passo a passo
// para adicionar como conector personalizado (por URL). Passos conferidos nas docs oficiais em 13/12/2026:
//   Claude:  claude.com/docs/connectors/custom/add-unlisted
//   ChatGPT: help.openai.com/en/articles/12584461 (Connecting custom MCP servers in ChatGPT)
import { useEffect, useRef, useState } from "react";
import { LINKS, MARCA, PLANO } from "../../site.js";
import { BotaoMetal, Seta } from "../../vendas/BotaoMetal.jsx";

const LINK_PAGO = "https://wpp.prismax.tech/mcp/SEU-LINK";
const LINK_PROPRIO = "https://SEU_DOMINIO/mcp/SEU-TOKEN";

const IAS = {
  claude: {
    nome: "Claude",
    abrir: { href: "https://claude.ai/customize/connectors", texto: "Abrir os conectores do Claude" },
    passos: [
      <>No site ou no app do Claude no computador, abra <b>Personalizar › Conectores</b>.</>,
      <>Clique em <b>Adicionar conector personalizado</b> (em alguns menus, primeiro no <b>+</b>).</>,
      <>Cole o link do seu conector no campo da URL e continue.</>,
      <>Na autenticação, escolha <b>sem login</b>: o seu link já é a sua chave. Clique em <b>Adicionar</b>.</>,
      <>Numa conversa, ligue o WhatsApp no <b>+ › Conectores</b> e peça: “resume minhas conversas de hoje”.</>,
    ],
    notas: [
      "Funciona em todos os planos do Claude. No grátis, cabe um conector personalizado.",
      "Depois de adicionado, funciona também no app do celular, inclusive por voz.",
      "Nos planos Team e Enterprise, quem adiciona é o dono da conta da empresa, em Configurações da organização › Conectores.",
    ],
  },
  chatgpt: {
    nome: "ChatGPT",
    abrir: { href: "https://chatgpt.com/plugins", texto: "Abrir os plugins do ChatGPT" },
    passos: [
      <>No navegador do computador, abra <b>chatgpt.com/plugins</b>. Pelo app do celular ainda não dá para adicionar.</>,
      <>Clique no <b>+</b> e depois em <b>Adicionar servidor MCP personalizado</b>.</>,
      <>Dê o nome <b>WhatsApp</b> e, em <b>Conexão</b>, cole o link do seu conector.</>,
      <>Na autenticação, escolha <b>sem autenticação</b>: o seu link já é a sua chave.</>,
      <>Marque o aviso, clique em <b>Criar como plugin</b> e instale o plugin. Depois é só pedir numa conversa.</>,
    ],
    notas: [
      "A OpenAI libera conector personalizado nos planos Business, Enterprise e Edu. Na empresa, pode ser preciso o administrador liberar.",
      "No Pro, o ChatGPT só deixa usar ações de leitura: ele resume, mas não envia.",
      "Usa o Plus ou o grátis? O Claude aceita o conector em qualquer plano.",
    ],
  },
};

function Asterisco() {
  return <img className="ci-claude" src="/icons/claude.svg" alt="" />;
}
function Balao() {
  return (
    <svg className="ci-balao" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2Z" />
    </svg>
  );
}
function Interrogacao() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
      <circle cx="10" cy="10" r="8.3" />
      <path d="M7.7 7.6a2.4 2.4 0 1 1 3.3 2.2c-.6.3-1 .8-1 1.5v.6" strokeLinecap="round" />
      <circle cx="10" cy="14.3" r=".6" fill="currentColor" stroke="none" />
    </svg>
  );
}
function Fechar() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <path d="m4 4 8 8M12 4l-8 8" />
    </svg>
  );
}
function Copiar({ texto }) {
  const [ok, setOk] = useState(false);
  const t = useRef();
  return (
    <button
      type="button"
      className="ci-copiar"
      aria-label={ok ? "Copiado" : "Copiar o formato do link"}
      onClick={async () => {
        try { await navigator.clipboard.writeText(texto); } catch { /* sem área de transferência: só mostra */ }
        setOk(true);
        clearTimeout(t.current);
        t.current = setTimeout(() => setOk(false), 2000);
      }}
    >
      {ok ? "Copiado" : "Copiar"}
    </button>
  );
}

// O celular: uma conversa no Claude usando o conector. Só ilustração (aria-hidden), com a descrição no figcaption.
function Celular({ ligado }) {
  const onda = [6, 11, 17, 9, 20, 14, 8, 18, 12, 22, 10, 16, 7, 13, 19, 10, 15, 8, 12, 6, 14, 9];
  return (
    <figure className={"ci-figura" + (ligado ? " on" : "")}>
      <div className="ci-celular" aria-hidden="true">
        <div className="ci-tela">
          <div className="ci-ilha" />
          <div className="ci-topo">
            <span className="ci-menu"><i /><i /><i /></span>
            <span className="ci-app"><Asterisco /> Claude</span>
            <span className="ci-acoes"><span>＋</span><span>···</span></span>
          </div>
          <div className="ci-conversa">
            <div className="ci-pedido ci-passo" style={{ "--i": 0 }}>
              <span className="ci-mencao">@WhatsApp</span> Resume minhas conversas de hoje e responde a Ana com um áudio na minha voz: o orçamento sai amanhã cedo.
            </div>
            <div className="ci-pensando ci-passo" style={{ "--i": 1 }}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2"><circle cx="8" cy="8" r="6" /><path d="M8 4.5V8l2.2 1.4" strokeLinecap="round" /></svg>
              Lendo as conversas de hoje e o seu jeito de escrever…
              <span className="ci-chevron">›</span>
            </div>
            <div className="ci-fonte ci-passo" style={{ "--i": 2 }}>
              <img src={MARCA.logo} alt="" /> WhatsApp Voice MCP <span className="ci-tag">Conector</span>
            </div>
            <div className="ci-cartao ci-passo" style={{ "--i": 3 }}>
              <div className="ci-numeros"><b>14</b> conversas hoje · <em>3 sem resposta</em></div>
              <ul>
                <li><span className="ci-av a">A</span>Ana <small>orçamento</small></li>
                <li><span className="ci-av b">B</span>Bruno <small>entrega</small></li>
                <li><span className="ci-av j">J</span>Júlia <small>quer marcar reunião</small></li>
              </ul>
            </div>
            <div className="ci-audio ci-passo" style={{ "--i": 4 }}>
              <div className="ci-audio-topo">Rascunho para a Ana · com a sua voz</div>
              <div className="ci-audio-linha">
                <span className="ci-play" />
                <span className="ci-onda">{onda.map((h, i) => <i key={i} style={{ height: h }} />)}</span>
                <small>0:06</small>
              </div>
              <p>“Oi Ana! Amanhã cedinho te mando o orçamento, tá?”</p>
            </div>
            <div className="ci-resposta ci-passo" style={{ "--i": 5 }}>Gravei com a sua voz. Posso mandar para a Ana?</div>
          </div>
          <div className="ci-entrada"><span>Responder ao Claude…</span><i /></div>
        </div>
      </div>
      <figcaption className="ci-oculto">
        Exemplo: no Claude, a pessoa pede para resumir o WhatsApp do dia e responder a Ana com um áudio. O conector lê as conversas, mostra quem ficou sem resposta e prepara o áudio com a voz da pessoa, que só é enviado depois do ok dela.
      </figcaption>
    </figure>
  );
}

function Guia({ ia, setIa, fechar }) {
  const [origem, setOrigem] = useState(0);
  const dados = IAS[ia];
  return (
    <div className="ci-guia">
      <div className="ci-guia-topo">
        <h2 id="ci-guia-titulo">Como conectar no {dados.nome}</h2>
        <button type="button" className="ci-x" onClick={fechar} aria-label="Fechar"><Fechar /></button>
      </div>

      <div className="ci-abas" role="tablist" aria-label="Assistente">
        {Object.entries(IAS).map(([chave, v]) => (
          <button key={chave} type="button" role="tab" aria-selected={ia === chave} onClick={() => setIa(chave)}>
            {chave === "claude" ? <Asterisco /> : <Balao />} {v.nome}
          </button>
        ))}
      </div>

      <section className="ci-bloco" aria-labelledby="ci-link-titulo">
        <h3 id="ci-link-titulo"><span className="ci-num">1</span>Tenha o link do seu conector</h3>
        <div className="ci-origem" role="radiogroup" aria-label="Qual versão você usa">
          <button type="button" role="radio" aria-checked={origem === 0} onClick={() => setOrigem(0)}>Tudo pronto</button>
          <button type="button" role="radio" aria-checked={origem === 1} onClick={() => setOrigem(1)}>Código aberto</button>
        </div>
        {origem === 0 ? (
          <>
            <p>Assine, leia o QR Code com o seu WhatsApp e receba o seu link pessoal. Nós temos as nossas próprias instâncias de WhatsApp e cuidamos de tudo com segurança: servidor, conexão e atualizações. Guarde o link como uma senha.</p>
            <div className="ci-link"><code>{LINK_PAGO}</code><Copiar texto={LINK_PAGO} /></div>
          </>
        ) : (
          <>
            <p>Suba o conector no seu próprio servidor seguindo o passo a passo do GitHub. O link fica no formato abaixo, com o token que você mesmo cria.</p>
            <div className="ci-link"><code>{LINK_PROPRIO}</code><Copiar texto={LINK_PROPRIO} /></div>
            <a className="ci-texto-link" href={LINKS.github} rel="noopener" target="_blank">Ver o código no GitHub ›</a>
          </>
        )}
      </section>

      <section className="ci-bloco" aria-labelledby="ci-passos-titulo">
        <h3 id="ci-passos-titulo"><span className="ci-num">2</span>Adicione no {dados.nome}</h3>
        <ol className="ci-passos">
          {dados.passos.map((p, i) => <li key={ia + i}>{p}</li>)}
        </ol>
        <ul className="ci-notas">
          {dados.notas.map((n, i) => <li key={ia + "n" + i}>{n}</li>)}
        </ul>
      </section>

      <p className="ci-diretorio">Ainda não estamos no diretório oficial do {dados.nome}, por isso a conexão é pelo link. Leva um minuto.</p>

      <div className="ci-guia-acoes">
        {origem === 0 ? (
          <BotaoMetal href={LINKS.assinar} tamanho="md">Assinar e receber meu link <Seta /></BotaoMetal>
        ) : null}
        <a className="ci-secundario" href={dados.abrir.href} target="_blank" rel="noopener">{dados.abrir.texto} ↗</a>
      </div>
    </div>
  );
}

export default function App() {
  const dialogo = useRef(null);
  const figura = useRef(null);
  const [ia, setIa] = useState("claude");
  const [aberto, setAberto] = useState(false);
  const [ligado, setLigado] = useState(false);

  // As mensagens do celular aparecem uma a uma quando ele entra na tela.
  useEffect(() => {
    const el = figura.current;
    if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) { setLigado(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setLigado(true); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const abrir = (qual) => {
    setIa(qual);
    setAberto(true);
    const d = dialogo.current;
    if (d && !d.open) (d.showModal ? d.showModal() : d.setAttribute("open", ""));
  };
  const fechar = () => dialogo.current?.close();

  return (
    <section id="conectar" aria-labelledby="ci-titulo">
      <div className="ci-brilho" aria-hidden="true" />
      <header className="ci-cabeca">
        <h2 id="ci-titulo">
          Seu WhatsApp com <span className="ci-destaque">a sua voz</span>
          <br />
          dentro do <span className="ci-selos" aria-hidden="true"><span className="ci-selo chatgpt"><Balao /></span><span className="ci-selo claude"><Asterisco /></span></span> Claude e do ChatGPT
        </h2>
        <button type="button" className="ci-como" onClick={() => abrir(ia)}>
          <Interrogacao /> Como conectar?
        </button>
      </header>

      <div className="ci-palco" ref={figura}>
        <Celular ligado={ligado} />
        <div className="ci-botoes">
          <button type="button" className="ci-botao claude" onClick={() => abrir("claude")} aria-haspopup="dialog">
            <Asterisco /> Conectar no Claude
          </button>
          <button type="button" className="ci-botao chatgpt" onClick={() => abrir("chatgpt")} aria-haspopup="dialog">
            <Balao /> Conectar no ChatGPT
          </button>
          <p className="ci-rodape">Você recebe o link depois de assinar o plano {PLANO.nome}, de {PLANO.por}{PLANO.periodo}. Ou suba no seu servidor com o código aberto.</p>
        </div>
      </div>

      <dialog
        ref={dialogo}
        className="ci-dialogo"
        aria-labelledby="ci-guia-titulo"
        onClose={() => setAberto(false)}
        onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}
      >
        {aberto && <Guia ia={ia} setIa={setIa} fechar={fechar} />}
      </dialog>
    </section>
  );
}
