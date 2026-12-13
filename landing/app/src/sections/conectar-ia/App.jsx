// "Conectar no Claude / no ChatGPT": título no padrão da landing, um celular com o conector em uso no Claude e
// uma opção para cada assistente.
// Enquanto o conector não está nos diretórios oficiais do Claude e do ChatGPT, cada botão abre o passo a passo
// para adicionar como conector personalizado (por URL). Passos conferidos nas docs oficiais em 13/12/2026:
//   Claude:  claude.com/docs/connectors/custom/add-unlisted
//   ChatGPT: help.openai.com/en/articles/12584461 (Connecting custom MCP servers in ChatGPT)
import { useEffect, useRef, useState } from "react";
import { LINKS, MARCA, PLANO } from "../../site.js";
import { BotaoMetal, Seta } from "../../vendas/BotaoMetal.jsx";
import { P_CLAUDE, P_OPENAI, P_WHATSAPP } from "./icones.js";

const LINK_PAGO = "https://mcp.prismax.tech/mcp";
const LINK_PROPRIO = "https://SEU_DOMINIO/mcp/SEU-TOKEN";

const IAS = {
  claude: {
    nome: "Claude",
    resumo: "Em todos os planos, também no app do celular",
    abrir: { href: "https://claude.ai/customize/connectors", texto: "Abrir o Claude" },
    passos: [
      <>No Claude, no site ou no app do computador, abra <b>Personalizar</b> › <b>Conectores</b>.</>,
      <>Clique em <b>+</b> e depois em <b>Adicionar conector personalizado</b>.</>,
      <>Dê o nome <b>WhatsApp</b>, cole o endereço do conector no campo da URL e clique em <b>Adicionar</b>.</>,
      <>Clique em <b>Conectar</b>. Abre a nossa página: entre com o e-mail da assinatura e clique em <b>Autorizar</b>.</>,
      <>Numa conversa, ligue o WhatsApp em <b>+</b> › <b>Conectores</b> e peça: “resume minhas conversas de hoje”.</>,
    ],
    notas: [
      "Funciona em todos os planos do Claude. No grátis, cabe um conector personalizado.",
      "Depois de adicionado, funciona também no app do celular, inclusive por voz.",
      "Nos planos Team e Enterprise, quem adiciona é o dono da conta, em Configurações da organização › Conectores.",
    ],
  },
  chatgpt: {
    nome: "ChatGPT",
    resumo: "Planos Business, Enterprise e Edu, no navegador",
    abrir: { href: "https://chatgpt.com/plugins", texto: "Abrir o ChatGPT" },
    passos: [
      <>No navegador do computador, abra <b>chatgpt.com/plugins</b>. Pelo app do celular ainda não dá para adicionar.</>,
      <>Clique em <b>+</b> e depois em <b>Adicionar servidor MCP personalizado</b>.</>,
      <>Dê o nome <b>WhatsApp</b> e, em <b>Conexão</b>, cole o endereço do conector.</>,
      <>Na autenticação, escolha <b>OAuth</b>, sem preencher nada. Na nossa página, entre com o seu e-mail e autorize.</>,
      <>Marque o aviso, clique em <b>Criar como plugin</b> e instale. Depois é só pedir numa conversa.</>,
    ],
    notas: [
      "A OpenAI libera conector personalizado nos planos Business, Enterprise e Edu. Na empresa, o administrador pode precisar liberar.",
      "No Pro, o ChatGPT só deixa usar ações de leitura: ele resume, mas não envia.",
      "Usa o Plus ou o grátis? O Claude aceita o conector em qualquer plano.",
    ],
  },
};

function Marca({ d, className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={d} fillRule="evenodd" />
    </svg>
  );
}
const LogoClaude = (p) => <Marca d={P_CLAUDE} {...p} />;
const LogoOpenAI = (p) => <Marca d={P_OPENAI} {...p} />;
const LogoWhatsApp = (p) => <Marca d={P_WHATSAPP} {...p} />;
const LOGO = { claude: LogoClaude, chatgpt: LogoOpenAI };

function Fechar() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d="m4 4 8 8M12 4l-8 8" />
    </svg>
  );
}
function Relogio() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
      <path d="M2.6 5.2A6 6 0 1 1 2 8" strokeLinecap="round" />
      <path d="M2 3v2.6h2.6M8 4.8V8l2 1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function Info() {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <circle cx="10" cy="10" r="8" />
      <path d="M10 9v5" strokeLinecap="round" />
      <circle cx="10" cy="6.3" r=".9" fill="currentColor" stroke="none" />
    </svg>
  );
}
function Copiar({ texto }) {
  const [ok, setOk] = useState(false);
  const t = useRef();
  return (
    <button
      type="button"
      className={"ci-copiar" + (ok ? " ok" : "")}
      aria-label={ok ? "Copiado" : "Copiar o formato do link"}
      onClick={async () => {
        try { await navigator.clipboard.writeText(texto); } catch { /* sem área de transferência: só mostra */ }
        setOk(true);
        clearTimeout(t.current);
        t.current = setTimeout(() => setOk(false), 2000);
      }}
    >
      {ok ? "Copiado ✓" : "Copiar"}
    </button>
  );
}

const ONDA = [5, 9, 14, 8, 17, 12, 7, 15, 10, 19, 9, 13, 6, 11, 16, 8, 12, 7, 10, 5, 12, 8, 6, 4];

// O celular: uma conversa no app do Claude usando o conector. Só ilustração (aria-hidden), descrita no figcaption.
function Celular({ ligado }) {
  return (
    <figure className={"ci-figura" + (ligado ? " on" : "")}>
      <div className="ci-celular" aria-hidden="true">
        <span className="ci-lado ci-lado-a" /><span className="ci-lado ci-lado-b" /><span className="ci-lado ci-lado-c" />
        <div className="ci-tela">
          <div className="ci-status">
            <b>9:41</b>
            <span className="ci-ilha" />
            <span className="ci-sinais"><span className="ci-barras"><i /><i /><i /><i /></span><span className="ci-bateria"><i /></span></span>
          </div>
          <div className="ci-topo">
            <span className="ci-redondo"><span className="ci-menu"><i /><i /></span><span className="ci-ponto" /></span>
            <span className="ci-app"><LogoClaude className="ci-asterisco" /> Claude</span>
            <span className="ci-pilula"><span>+</span><span className="ci-tres"><i /><i /><i /></span></span>
          </div>

          <div className="ci-conversa">
            <div className="ci-pedido ci-passo" style={{ "--i": 0 }}>
              <span className="ci-mencao"><LogoWhatsApp /> WhatsApp</span> Resume minhas conversas de hoje e responde a Ana com um áudio na minha voz
            </div>
            <div className="ci-pensando ci-passo" style={{ "--i": 1 }}>
              <Relogio /> <span>Li as 14 conversas de hoje</span><span className="ci-chevron">›</span>
            </div>
            <div className="ci-resumo ci-passo" style={{ "--i": 2 }}>
              Três pedem resposta. A mais urgente é a da <b>Ana</b>, que quer o orçamento hoje.
            </div>
            <div className="ci-ferramenta ci-passo" style={{ "--i": 3 }}>
              <img src={MARCA.logo} alt="" /> <span>WhatsApp Voice MCP</span> <em>áudio pronto</em>
            </div>

            <div className="ci-zap ci-passo" style={{ "--i": 4 }}>
              <div className="ci-zap-topo">
                <span className="ci-av">A</span>
                <span className="ci-zap-nome">Ana<small>online</small></span>
                <LogoWhatsApp className="ci-zap-logo" />
              </div>
              <div className="ci-zap-corpo">
                <div className="ci-balao-in">Consegue me mandar o orçamento hoje? <small>14:02</small></div>
                <div className="ci-balao-out">
                  <span className="ci-foto">F<i /></span>
                  <span className="ci-play" />
                  <span className="ci-onda">{ONDA.map((h, i) => <i key={i} style={{ height: h }} />)}</span>
                  <small className="ci-dur">0:06</small>
                  <small className="ci-hora">14:05 <b>✓✓</b></small>
                </div>
              </div>
            </div>

            <div className="ci-resposta ci-passo" style={{ "--i": 5 }}>
              Gravei com a sua voz: <i>“Oi Ana! Te mando o orçamento ainda hoje, tá?”</i> Posso enviar?
            </div>
            <div className="ci-chips ci-passo" style={{ "--i": 6 }}><span>Pode enviar</span><span>Ajustar</span></div>
          </div>

          <div className="ci-caixa">
            <span>Responder ao Claude</span>
            <span className="ci-caixa-acoes"><i className="ci-caixa-mais">+</i><i className="ci-caixa-mic" /></span>
          </div>
        </div>
      </div>
      <figcaption className="ci-oculto">
        Exemplo: no Claude, a pessoa pede para resumir o WhatsApp do dia e responder a Ana com um áudio. O conector lê as conversas e prepara o áudio com a voz da pessoa, que só é enviado depois do ok dela.
      </figcaption>
    </figure>
  );
}

function Guia({ ia, setIa, fechar }) {
  const [origem, setOrigem] = useState(0);
  const dados = IAS[ia];
  const Logo = LOGO[ia];
  return (
    <div className={"ci-guia " + ia}>
      <span className="ci-alca" aria-hidden="true" />
      <div className="ci-guia-topo">
        <span className="ci-tile"><Logo className={ia} /></span>
        <div className="ci-guia-titulos">
          <h2 id="ci-guia-titulo">Conectar no {dados.nome}</h2>
          <p>Leva um minuto. Até entrarmos no diretório oficial do {dados.nome}, a conexão é feita com o seu link.</p>
        </div>
        <button type="button" className="ci-x" onClick={fechar} aria-label="Fechar"><Fechar /></button>
      </div>

      <div className="ci-abas" role="tablist" aria-label="Assistente">
        {Object.entries(IAS).map(([chave, v]) => {
          const L = LOGO[chave];
          return (
            <button key={chave} type="button" role="tab" aria-selected={ia === chave} onClick={() => setIa(chave)}>
              <L className={"ci-aba-logo " + chave} /> {v.nome}
            </button>
          );
        })}
      </div>

      <ol className="ci-linha">
        <li className="ci-etapa ci-etapa-link">
          <h3 id="ci-link-titulo">O endereço do conector</h3>
          <div className="ci-origem" role="radiogroup" aria-labelledby="ci-link-titulo">
            <button type="button" role="radio" aria-checked={origem === 0} onClick={() => setOrigem(0)}>Tudo pronto</button>
            <button type="button" role="radio" aria-checked={origem === 1} onClick={() => setOrigem(1)}>Código aberto</button>
          </div>
          {origem === 0 ? (
            <p>Assine e leia o QR Code no seu painel. O endereço é o mesmo para todo mundo: quem entra é você, com um código no seu e-mail. Nós cuidamos de servidor, conexão e atualizações.</p>
          ) : (
            <p>Suba o conector no seu próprio servidor com o passo a passo do <a href={LINKS.github} rel="noopener" target="_blank">GitHub</a>. O token do link é você quem cria.</p>
          )}
          <div className="ci-link">
            <code>{origem === 0 ? LINK_PAGO : LINK_PROPRIO}</code>
            <Copiar texto={origem === 0 ? LINK_PAGO : LINK_PROPRIO} />
          </div>
          <small className="ci-dica">{origem === 0 ? "Sem chave para guardar: cada assistente só entra depois que você autoriza." : "Guarde o link como uma senha: quem tem o link usa o seu WhatsApp."}</small>
        </li>
        {dados.passos.map((p, i) => <li key={ia + i} className="ci-etapa"><p>{p}</p></li>)}
      </ol>

      <div className="ci-notas">
        <Info />
        <ul>{dados.notas.map((n, i) => <li key={ia + "n" + i}>{n}</li>)}</ul>
      </div>

      <div className="ci-guia-acoes">
        {origem === 0 ? <BotaoMetal href={LINKS.assinar} tamanho="md">Assinar e conectar <Seta /></BotaoMetal> : null}
        <a className={"ci-abrir " + ia} href={dados.abrir.href} target="_blank" rel="noopener">
          <Logo className={"ci-abrir-logo " + ia} /> {dados.abrir.texto} <span aria-hidden="true">↗</span>
        </a>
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
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setLigado(true); return; }
    // Confere a posição na rolagem: funciona igual em página e em iframe.
    let quadro = 0;
    const parar = () => { cancelAnimationFrame(quadro); removeEventListener("scroll", conferir); removeEventListener("resize", conferir); };
    function conferir() {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        if (r.top < innerHeight * 0.85 && r.bottom > 0) { setLigado(true); parar(); }
      });
    }
    addEventListener("scroll", conferir, { passive: true });
    addEventListener("resize", conferir);
    conferir();
    return parar;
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
      <div className="ci-grade">
        <div className="ci-texto">
          <p className="ci-etiqueta">Claude e ChatGPT</p>
          <h2 id="ci-titulo">
            Seu WhatsApp com <span className="ci-gradiente">a sua voz</span>
            <br className="ci-quebra" /> no Claude e no ChatGPT{" "}
            <span className="ci-selos" aria-hidden="true">
              <span className="ci-selo"><LogoClaude className="claude" /></span>
              <span className="ci-selo"><LogoOpenAI /></span>
            </span>
          </h2>
          <p className="ci-sub">Conecte uma vez, com o seu e-mail, e peça numa conversa: o assistente lê, resume e responde com a sua voz.</p>

          <div className="ci-opcoes">
            {Object.entries(IAS).map(([chave, v]) => {
              const L = LOGO[chave];
              return (
                <button key={chave} type="button" className={"ci-opcao " + chave} onClick={() => abrir(chave)} aria-haspopup="dialog">
                  <span className="ci-opcao-logo"><L className={chave} /></span>
                  <span className="ci-opcao-texto">
                    <b>Conectar no {v.nome}</b>
                    <small>{v.resumo}</small>
                  </span>
                  <span className="ci-opcao-seta" aria-hidden="true">›</span>
                </button>
              );
            })}
          </div>

          <div className="ci-acoes">
            <BotaoMetal href={LINKS.assinar} tamanho="md">Assinar e conectar <Seta /></BotaoMetal>
            <button type="button" className="ci-secundario" onClick={() => abrir(ia)} aria-haspopup="dialog">Como conectar?</button>
          </div>
          <p className="ci-rodape">O link chega depois de assinar o plano {PLANO.nome}, por {PLANO.por}{PLANO.periodo}. Ou suba no seu servidor com o código aberto.</p>
        </div>

        <div className="ci-vitrine" ref={figura}>
          <Celular ligado={ligado} />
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
