// "Dê mãos ao seu assistente": a conversa acontece no meio e as janelas em volta reagem a ela.
// O roteiro anda por passos (setTimeout) e só com o bloco na tela; todo o movimento é CSS. Nada é
// recalculado a cada quadro.
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNaTela } from "../../vendas/naTela.js";

const CONVERSA = [
  {
    pedido: "Resume minhas conversas de hoje. Quem ficou sem resposta?",
    resposta:
      "Hoje foram 14 conversas. Três estão sem resposta há mais de 2 h: Ana (orçamento), Bruno (entrega) e Júlia (quer marcar uma reunião).",
    pensando: "Lendo suas conversas",
    espera: 1300,
    acoes: ["14 conversas lidas"],
  },
  {
    pedido: "Responde a Ana no meu estilo: o orçamento sai amanhã cedo. Manda em áudio, com a minha voz.",
    resposta:
      "Rascunho pronto, do seu jeito: “Oi Ana! Amanhã cedinho te mando o orçamento, tá?” Gravei o áudio com a sua voz. Posso mandar?",
    pensando: "Gravando com a sua voz",
    espera: 2600,
    acoes: ["Seu estilo", "Áudio de 6 s"],
  },
  {
    pedido: "Pode mandar. E marca a Júlia sexta às 15h e manda o convite.",
    resposta:
      "Áudio enviado para a Ana. Sexta às 15h está livre: criei o compromisso com a Júlia, com lembrete 1 h antes. Mando o convite?",
    pensando: "Conferindo a agenda",
    espera: 1400,
    acoes: ["Áudio enviado", "Compromisso criado"],
  },
  {
    pedido: "Pode mandar.",
    resposta: "Pronto. Convite enviado para a Júlia e lembrete marcado.",
    pensando: "Enviando",
    espera: 900,
    acoes: ["Convite enviado"],
  },
];
const LETRA = 20, PALAVRA = 48;
const DIGITA = 0, PENSA = 1, RESPONDE = 2, PRONTO = 3;

// Um passo por fase de cada pedido. Começa com o primeiro pedido já enviado: ninguém vê o chat vazio.
const PASSOS = CONVERSA.flatMap((c, cap) => [
  { cap, fase: DIGITA, dura: c.pedido.length * LETRA + 450 },
  { cap, fase: PENSA, dura: c.espera },
  { cap, fase: RESPONDE, dura: c.resposta.split(" ").length * PALAVRA + 350 },
  { cap, fase: PRONTO, dura: 2100 },
]).slice(1);

function situacao({ cap, fase }) {
  return {
    cap,
    fase,
    resumido: cap > 0 || fase >= RESPONDE,
    gravando: cap === 1 && fase === PENSA,
    rascunho: cap > 1 || (cap === 1 && fase >= RESPONDE),
    audioEnviado: cap > 2 || (cap === 2 && fase >= PENSA),
    marcado: cap > 2 || (cap === 2 && fase >= RESPONDE),
    convite: cap === 3 && fase >= RESPONDE,
  };
}

const TRACOS = {
  send: "M8 13V3m-4 4 4-4 4 4",
  spark: "m9 1 1.7 4.3L15 7l-4.3 1.7L9 13l-1.7-4.3L3 7l4.3-1.7ZM3 1v4M1 3h4m-2 8v4m-2-2h4",
  check: "m3.5 8.5 3 3 6-7",
  anexo: "m13 7.5-5.2 5.2a3 3 0 0 1-4.3-4.3l5.6-5.6a2 2 0 0 1 2.9 2.9L6.4 11.200a1 1 0 0 1-1.4-1.400L9.800 5",
  mic: "M8 1.800a2 2 0 0 0-2 2v3.800a2 2 0 0 0 4 0V3.800a2 2 0 0 0-2-2ZM3.500 7.500a4.500 4.500 0 0 0 9 0M8 12v2.300",
  ler: "M2.500 3.500h11v7.500h-6L4.500 13.500V11h-2ZM5 6h6M5 8.300h4",
  agenda: "M3 3.500h10v10H3ZM3 6.500h10M5.500 2v2.500M10.500 2v2.500",
  convite: "M2 4h12v8.500H2ZM2.500 4.500 8 9l5.500-4.500",
};
function Icone({ n }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={TRACOS[n]} />
    </svg>
  );
}

const prende = (x, a, b) => Math.min(b, Math.max(a, x));

/* Janela que dá para arrastar com o mouse ou com as setas (como antes). */
function Janela({ nome, titulo, className = "", children }) {
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [solta, setSolta] = useState(true);
  const pega = useRef(null);
  const mover = (x, y) => setPos({ x: prende(x, -240, 240), y: prende(y, -160, 160) });
  const teclado = (e) => {
    const d = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
    if (!d && e.key !== "Home") return;
    e.preventDefault();
    if (d) mover(pos.x + d[0], pos.y + d[1]);
    else mover(0, 0);
  };
  const soltar = () => ((pega.current = null), setSolta(true));
  return (
    <div
      className={`janela ${className}`}
      style={pos.x || pos.y || !solta ? { transform: `translate(${pos.x}px,${pos.y}px)`, zIndex: 5 } : undefined}
      onPointerMove={(e) => pega.current && mover(pega.current.px + e.clientX - pega.current.x, pega.current.py + e.clientY - pega.current.y)}
      onPointerUp={soltar}
      onPointerCancel={soltar}
    >
      <button
        type="button"
        className="barra"
        aria-label={`Mover a janela ${titulo}. Use as setas para mover e Home para voltar.`}
        onKeyDown={teclado}
        onPointerDown={(e) => {
          if (e.button !== 0 || e.pointerType === "touch") return;
          pega.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y };
          setSolta(false);
          e.currentTarget.parentElement.setPointerCapture(e.pointerId);
        }}
      >
        <span className="pontos"><i /><i /><i /></span>
        <span>{titulo}</span>
        {nome === "chat" && <span className="ao-vivo">WhatsApp conectado</span>}
      </button>
      {children}
    </div>
  );
}

const HORAS = [34, 52, 46, 70, 61, 88, 78, 96];
const Conversas = memo(function Conversas({ resumido, gravando, rascunho, audioEnviado, marcado, convite }) {
  const pessoas = [
    ["A", "Ana", "Orçamento", audioEnviado ? "Respondida" : rascunho ? "Rascunho" : gravando ? "Gravando" : "há 2 h", audioEnviado],
    ["B", "Bruno", "Entrega", "há 3 h", false],
    ["J", "Júlia", "Reunião", convite ? "Convite enviado" : marcado ? "Sex, 15h" : "há 2 h", convite],
  ];
  return (
    <div className="conversas">
      <div className="numeros">
        <div>
          <small>Conversas</small>
          <strong>14</strong>
        </div>
        <div>
          <small>Sem resposta</small>
          <strong className="conta" key={audioEnviado + convite}>{3 - audioEnviado - convite}</strong>
        </div>
        <span className="barras" aria-hidden="true">
          {HORAS.map((h, i) => <i key={i} style={{ height: h + "%", "--i": i }} />)}
        </span>
      </div>
      <ul>
        {pessoas.map(([letra, nome, assunto, estado, feito]) => (
          <li key={nome} className={(feito ? "feito" : "") + (resumido ? " vista" : "")}>
            <span className={"foto foto-" + letra}>{letra}</span>
            <span className="quem">
              <b>{nome}</b>
              <small>{assunto}</small>
            </span>
            <em key={estado}>{feito && <Icone n="check" />}{estado}</em>
          </li>
        ))}
      </ul>
    </div>
  );
});

const Acoes = memo(function Acoes({ cap, resumido, rascunho, audioEnviado, marcado, convite }) {
  const linhas = [
    ["ler", "Ler e resumir", resumido, "14 conversas"],
    ["mic", "Gravar com a sua voz", rascunho, audioEnviado ? "Enviado" : "6 s"],
    ["agenda", "Marcar na agenda", marcado, "Sex, 15h"],
    ["convite", "Mandar o convite", convite, "Enviado"],
  ];
  return (
    <ul className="acoes">
      {linhas.map(([icone, texto, feito, valor], i) => (
        <li key={texto} className={feito ? "feito" : i === cap ? "agora" : ""}>
          <span className="acao-icone"><Icone n={feito ? "check" : icone} /></span>
          <span>{texto}</span>
          <b>{feito ? valor : i === cap ? "agora" : ""}</b>
        </li>
      ))}
    </ul>
  );
});

const ONDA = [8, 14, 22, 12, 26, 18, 10, 24, 16, 28, 12, 20, 9, 17, 25, 13, 21, 11, 19, 7];
const Onda = () => (
  <span className="onda" aria-hidden="true">
    {ONDA.map((h, i) => <i key={i} style={{ height: h, "--i": i }} />)}
  </span>
);
const Celular = memo(function Celular({ gravando, rascunho, audioEnviado }) {
  return (
    <div className="celular">
      <div className="tela">
        <div className="ilha" />
        <div className="topo">
          <span className="foto foto-A">A</span>
          <span className="quem">
            <b>Ana</b>
            <small>online</small>
          </span>
        </div>
        <div className="mensagens">
          <span className="dia">Hoje</span>
          <p className="balao">Oi! Consegue me mandar o orçamento hoje?<time>14:02</time></p>
          <p className="balao">Preciso fechar até amanhã.<time>14:03</time></p>
          {rascunho && (
            <div className={"balao meu" + (audioEnviado ? " enviado" : "")}>
              <span className="rotulo">{audioEnviado ? "Sua voz" : "Rascunho com a sua voz"}</span>
              <span className="audio"><i className="tocar" /><Onda /><small>0:06</small></span>
              <time>16:40{audioEnviado ? " ✓✓" : ""}</time>
            </div>
          )}
          {audioEnviado && <p className="balao resposta">Perfeito, obrigada! 🙌<time>16:41</time></p>}
        </div>
        <div className={"pe" + (gravando ? " gravando" : audioEnviado ? " entregue" : "")}>
          {gravando ? (
            <><i className="rec" /><Onda /></>
          ) : (
            <span key={String(rascunho) + audioEnviado}>
              {audioEnviado ? "Áudio entregue" : rascunho ? "Esperando o seu ok" : "Nada sai sem você aprovar"}
            </span>
          )}
        </div>
      </div>
    </div>
  );
});

/* Texto que aparece letra a letra ou palavra a palavra, com atraso em CSS. O espaço já fica reservado. */
function Surge({ texto, passo, letras = false }) {
  const partes = letras ? [...texto] : texto.split(/(?<= )/);
  return partes.map((t, i) => <span key={i} className="surge" style={{ animationDelay: i * passo + "ms" }}>{t}</span>);
}

function Troca({ c, atual, fase }) {
  const responde = !atual || fase >= RESPONDE;
  return (
    <div className="troca-chat">
      <p className="pedido">{c.pedido}</p>
      <div className="assistente">
        <span className="marca"><Icone n="spark" /></span>
        {responde ? (
          <div className="resposta-ia">
            <p>{atual && fase === RESPONDE ? <Surge texto={c.resposta} passo={PALAVRA} /> : c.resposta}</p>
            <div className={"etiquetas" + (!atual || fase === PRONTO ? " visivel" : "")}>
              {c.acoes.map((a) => <span key={a}><Icone n="check" />{a}</span>)}
            </div>
          </div>
        ) : (
          <p className="pensando">{c.pensando}<i /><i /><i /></p>
        )}
      </div>
    </div>
  );
}

function Chat({ cap, fase }) {
  const caixa = useRef(null), lista = useRef(null);
  const [sobe, setSobe] = useState(0);
  // A conversa sobe de uma vez só, com transição de CSS, quando entra coisa nova.
  useLayoutEffect(() => {
    const medir = () => setSobe(Math.max(0, lista.current.offsetHeight - caixa.current.clientHeight));
    medir();
    const o = new ResizeObserver(medir);
    o.observe(lista.current);
    o.observe(caixa.current);
    return () => o.disconnect();
  }, []);
  const digitando = fase === DIGITA;
  return (
    <>
      <div className={"historico" + (sobe ? " rolou" : "")} ref={caixa}>
        <div ref={lista} style={{ transform: `translate3d(0,${-sobe}px,0)` }}>
          {CONVERSA.slice(0, digitando ? cap : cap + 1).map((c, i) => <Troca key={i} c={c} atual={i === cap} fase={fase} />)}
        </div>
      </div>
      <div className={"escrever" + (digitando ? " digitando" : "")}>
        <p>{digitando ? <Surge key={cap} texto={CONVERSA[cap].pedido} passo={LETRA} letras /> : <span className="vazio">Peça qualquer coisa…</span>}</p>
        <div className="ferramentas">
          <span><Icone n="anexo" /></span>
          <span><Icone n="mic" /></span>
          <span className="enviar"><Icone n="send" /></span>
        </div>
      </div>
    </>
  );
}

export default function App() {
  const cena = useRef(null);
  const chegou = useNaTela(cena, "0px 0px -22% 0px");
  const [entrou, setEntrou] = useState(false);
  const [passo, setPasso] = useState(0);
  useEffect(() => {
    if (!chegou) return;
    setEntrou(true);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setPasso(PASSOS.length - 1);
    if (passo >= PASSOS.length - 1) return;
    const t = setTimeout(() => setPasso(passo + 1), PASSOS[passo].dura);
    return () => clearTimeout(t);
  }, [chegou, passo]);
  // Saiu da tela depois do fim: na próxima visita a conversa começa de novo.
  useEffect(() => {
    if (!chegou && passo === PASSOS.length - 1) setPasso(0);
  }, [chegou]);
  const { cap, fase, ...s } = situacao(PASSOS[passo]);
  return (
    <main>
      <section id="agents">
        <div className="heading">
          <p className="eyebrow">Assistentes adoram o WhatsApp Voice MCP</p>
          <h2>Dê mãos ao seu assistente<br />no seu WhatsApp</h2>
          <p className="subtitle">Ele lê, resume, escreve no seu estilo e grava com a sua voz. <br />Você só aprova o que sai.</p>
        </div>
        <div className={"cena" + (entrou ? " entrou" : "")} ref={cena} data-passo={passo}>
          <div className="lado">
            <Janela titulo="Conversas de hoje" className="j1"><Conversas {...s} /></Janela>
            <Janela titulo="O que ele está fazendo" className="j2"><Acoes cap={cap} {...s} /></Janela>
          </div>
          <Janela nome="chat" titulo="Seu assistente" className="chat"><Chat cap={cap} fase={fase} /></Janela>
          <Celular gravando={s.gravando} rascunho={s.rascunho} audioEnviado={s.audioEnviado} />
        </div>
      </section>
    </main>
  );
}
