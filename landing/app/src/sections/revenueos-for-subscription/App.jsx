"use strict";
import React, { useState, useEffect, useRef } from "react";
import { useNaTela } from "../../vendas/naTela.js";
import { LINKS, MARCA, INTEGRACOES } from "../../site.js";
import { BotaoMetal, Seta } from "../../vendas/BotaoMetal.jsx";
import "./style.css";

const A = "/sections/revenueos-for-subscription/";

const tabs = ["Mensagens e resumo", "Conexão", "Voz clonada", "Atendente de IA", "Agenda"];
const titles = ["Conversas de hoje", "Infraestrutura do conector", "Voz clonada", "Base de conhecimento", "Agenda"];
const durations = [7e3, 1e4, 7e3, 7e3, 1e4];

/* Ícones de linha genéricos (sem marca), no traço dos ícones da captura. */
const ICONS = {
  chat: "M21 11.5a8.4 8.4 0 0 1-12.3 7.5L3 21l2-5.4A8.5 8.5 0 1 1 21 11.5Z",
  pen: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 3a4 4 0 1 0 0 8a4 4 0 1 0 0-8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  text: "M4 6h16M4 11h10M4 16h6M15 15v4M18 13v8M21 16v2",
  mic: "M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3ZM5 10a7 7 0 0 0 14 0M12 17v5",
  wave: "M3 10v4M7 7v10M11 4v16M15 8v8M19 6v12",
  rec: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6",
  bot: "M7 8h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3ZM12 8V4M9.5 13v2M14.5 13v2M2 13v2M22 13v2",
  book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5ZM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5",
  calendar: "M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM16 2v4M8 2v4M3 10h18",
  image: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM9 7a2 2 0 1 0 0 4a2 2 0 1 0 0-4M21 15l-5-5L5 21",
  check: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M8.5 12.5l2.5 2.5 5-5.5",
  gauge: "M12 14l4-4M3.3 19a10 10 0 1 1 17.4 0",
  download: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
  plug: "M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z",
  code: "M16 18l6-6-6-6M8 6l-6 6 6 6",
  server: "M4 3h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM4 13h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2ZM6 7h.01M6 17h.01",
  terminal: "M4 17l6-6-6-6M12 19h8",
  user: "M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8M4 21a8 8 0 0 1 16 0",
  headset: "M3 18v-6a9 9 0 0 1 18 0v6M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3ZM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3Z",
  trend: "M22 7l-8.5 8.5-5-5L2 17M16 7h6v6",
  briefcase: "M4 7h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2",
  clock: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M12 6v6l4 2",
  zap: "M13 2 3 14h9l-1 8 10-12h-9l1-8Z",
  spark: "m11 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2ZM19 2v5M16.5 4.5h5M4 18v4M2 20h4",
  branch: "M6 3v12M18 3a3 3 0 1 0 0 6a3 3 0 1 0 0-6M6 15a3 3 0 1 0 0 6a3 3 0 1 0 0-6M18 9a9 9 0 0 1-9 9",
  box: "M21 8l-9-5-9 5v8l9 5 9-5ZM3 8l9 5 9-5M12 13v8",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  lock: "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM7 11V7a5 5 0 0 1 10 0v4",
  star: "M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10ZM9 12l2 2 4-4",
  scale: "M12 3v18M7 21h10M4 7h16M7 7l-3 7a3 3 0 0 0 6 0ZM17 7l-3 7a3 3 0 0 0 6 0Z",
  flask: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3",
  phone: "M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM12 18h.01",
};
function Ico({ n }) {
  return <svg className='ico' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.6' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true'><path d={ICONS[n]} /></svg>;
}
/* Ícone de marca quando existe em /icons; senão, ícone de linha genérico. */
function Brand({ src, n }) {
  return src ? <img src={src} alt='' /> : <Ico n={n} />;
}
function Spark() {
  return <svg viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.6' strokeLinecap='round' strokeLinejoin='round'><path d='m11 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z' /><path d='M19 2v5M16.5 4.5h5M4 18v4M2 20h4' /></svg>;
}
function Mark({ className = "" }) {
  return <span className={"mark " + className}><img src={MARCA.logo} alt='' /></span>;
}

/* Itens dos mega menus: string = título da coluna (caixa alta); objeto = link. */
const I = (t, href, icon, extra = {}) => ({ t, href, icon, ...extra });
const productMenus = {
  Produto: [
    ["MENSAGENS", I("Ler e resumir", "#como-funciona", "chat"), I("Escrever no seu estilo", "#como-funciona", "pen"), I("Envio em lote", "#como-funciona", "users"), I("Arquivos e imagens", "#como-funciona", "image")],
    ["VOZ", I("Voz clonada", "#como-funciona", "mic", { novo: true }), I("Áudio \"gravando...\"", "#como-funciona", "rec"), I("Transcrição de áudios", "#como-funciona", "text")],
    ["IA", I("Atendente de IA", "#como-funciona", "bot"), I("Base de conhecimento", "#como-funciona", "book"), I("Agenda", "#como-funciona", "calendar"), I("Imagens e vídeos", "#como-funciona", "spark")],
  ],
  Solução: [
    ["POR PAPEL", I("Dono de negócio", "#como-funciona", "briefcase"), I("Atendimento", "#como-funciona", "headset"), I("Vendas", "#como-funciona", "trend"), I("Profissional autônomo", "#como-funciona", "user")],
    ["COMO COMEÇAR", I("Assinar o Tudo pronto", LINKS.assinar, "zap"), I("Ver como conectar", LINKS.conectar, "plug"), I("Prisma, tudo feito por nós", LINKS.prisma, "spark")],
    ["POR OBJETIVO", I("Responder mais rápido", "#como-funciona", "clock"), I("Ninguém sem resposta", "#como-funciona", "list"), I("Falar com a sua voz", "#como-funciona", "mic"), I("Agendar sem conflito", "#como-funciona", "calendar")],
  ],
  Integrações: [
    ["ASSISTENTES", I("Claude", "#integracoes", null, { img: "/icons/claude.svg" }), I("ChatGPT", "#integracoes", "chat"), I("Cursor", "#integracoes", null, { img: "/icons/cursor.svg" }), I("Gemini", "#integracoes", null, { img: "/icons/googlegemini.svg" }), I("GitHub Copilot", "#integracoes", null, { img: "/icons/githubcopilot.svg" })],
    ["VOZ E TRANSCRIÇÃO", I("ElevenLabs", "#integracoes", null, { img: "/icons/elevenlabs.svg" }), I("Fish Audio", "#integracoes", null, { img: "/icons/fishaudio.svg" }), I("Kokoro", "#integracoes", "wave"), I("Whisper", "#integracoes", "text")],
    ["AUTOMAÇÃO E MÍDIA", I("OpenRouter", "#integracoes", null, { img: "/icons/openrouter.svg" }), I("Google Agenda", "#integracoes", null, { img: "/icons/googlecalendar.svg" }), I("n8n", "#integracoes", null, { img: "/icons/n8n.svg" }), I("Zapier", "#integracoes", null, { img: "/icons/zapier.svg" }), I("Make", "#integracoes", null, { img: "/icons/make.svg" })],
  ],
  Segurança: [
    ["VOCÊ NO CONTROLE", I("Você aprova cada envio", "#seguranca", "check"), I("Modo automático só se quiser", "#seguranca", "zap"), I("Limites por hora e por dia", "#seguranca", "gauge")],
    ["SEUS DADOS", I("Token guardado só em hash", "#seguranca", "lock"), I("Auditoria sem o texto das mensagens", "#seguranca", "shield"), I("Dados de cada cliente separados", "#seguranca", "server")],
    ["CÓDIGO ABERTO", I("GitHub ★", LINKS.github, "star"), I("Licença MIT", LINKS.github, "scale"), I("103 testes automatizados", LINKS.github, "flask")],
  ],
};
const otherMenus = {
  Recursos: [
    ["CONECTAR", I("Como conectar no Claude", LINKS.conectar), I("Como conectar no ChatGPT", LINKS.conectar)],
    ["CONFIANÇA", I("Segurança", "#seguranca"), I("Termos de uso", LINKS.termos), I("Privacidade", LINKS.privacidade)],
    ["QUEM FAZ", I("Quem sou eu", LINKS.sobre), I("GitHub ★", LINKS.github), I("Licença MIT", LINKS.github)],
  ],
};
const initials = (nome) => {
  const w = nome.split(" ");
  return w.length > 1 ? w[0][0] + w[1][0] : nome.slice(0, 2);
};

function Header() {
  const [menu, setMenu] = useState(""), [sub, setSub] = useState("Produto");
  const nav = useRef();
  useEffect(() => {
    const close = (e) => {
      if (e.key === "Escape" || e.type === "pointerdown" && !nav.current?.contains(e.target)) setMenu("");
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", close);
    };
  }, []);
  const groups = menu === "Produto" ? productMenus[sub] : otherMenus[menu] || [];
  return <header className='site-header' ref={nav} onMouseLeave={() => setMenu("")}><nav><a href='/' aria-label={MARCA.nome}><img className='logo' src={MARCA.wordmark} alt={MARCA.nome} /></a><div className='nav-items'>{["Produto", "Integrações", "Recursos"].map((n) => <button key={n} className={menu === n ? "open" : ""} aria-expanded={menu === n} onMouseEnter={() => setMenu(n)} onClick={() => setMenu(menu === n ? "" : n)}>{n}<span className='chevron'>⌄</span></button>)}<a href='#planos'>Planos</a><a href={LINKS.prisma} className='web2app prisma-link' aria-label='Prisma'><svg width='20' height='20' viewBox='0 0 40 40' aria-hidden='true'><circle cx='20' cy='20' r='20' fill='#945cec' /><path d='M20 9.5L29.5 27.5H10.5ZM20 9.5L22.5 27.5' stroke='#0f051e' strokeWidth='4.2' strokeLinecap='round' strokeLinejoin='round' fill='none' /></svg><span>prisma</span></a></div><div className='accounts'><a className='github-link' href={LINKS.github} aria-label={LINKS.githubTexto} title={LINKS.githubTexto}><img src='/icons/github.svg' alt='' width='22' height='22' /></a><a className='button small' href={LINKS.painel}>Entrar</a><BotaoMetal href={LINKS.assinar} tamanho='sm' className='bm-nav'>Assinar</BotaoMetal></div><button className='mobile-menu' aria-label='Abrir menu' aria-expanded={Boolean(menu)} onClick={() => setMenu(menu ? "" : "Produto")}><svg viewBox='0 0 24 24' width='24' height='24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' aria-hidden='true'><path d={menu ? 'M6 6l12 12M18 6L6 18' : 'M4 8h16M4 16h16'} /></svg></button></nav>
{menu && <div className={"mega " + (menu === "Produto" ? "product-menu" : "")} onClick={(e) => e.target.closest("a") && setMenu("")}>
{menu === "Produto" && <aside>{Object.keys(productMenus).map((n) => <button key={n} className={sub === n ? "selected" : ""} onMouseEnter={() => setSub(n)} onClick={() => setSub(n)}>{n}<span>›</span></button>)}</aside>}
{menu === "Integrações" ? <div className='stories integracoes-menu'><small>INTEGRAÇÕES</small><div>{INTEGRACOES.map((c) => <a key={c.nome} href='#integracoes'><i aria-hidden='true'>{c.icone ? <img src={c.icone} alt='' /> : initials(c.nome)}</i><span><b>{c.nome}</b></span></a>)}</div><a className='stories-all' href={LINKS.assinar}>Assinar e conectar tudo <span>›</span></a></div> : <div className='menu-content'>{menu === "Produto" && <div className='menu-top'><a href='#como-funciona'>Como funciona</a><a href='#seguranca'>Você aprova tudo</a><a href={LINKS.conectar}>Ver como conectar</a><a href={LINKS.painel}>Entrar no painel</a></div>}<div className='menu-columns'>{groups.map((g, i) => <div key={menu + sub + i} className='menu-column'>{g.map((n, j) => typeof n === "string" ? <small key={j}>{n}</small> : <a key={j} href={n.href}>{menu === "Produto" && <i>{n.img ? <img src={n.img} alt='' /> : <Ico n={n.icon} />}</i>}{n.t}{n.novo && <em>novo</em>}</a>)}</div>)}</div></div>}</div>}</header>;
}

function Pixels() {
  let ref = useRef();
  useEffect(() => {
    // Só os pontos que mudam são redesenhados, e nada roda com o topo fora da tela.
    const c = ref.current, ctx = c.getContext("2d");
    let timer = 0, last = 0, w = 0, h = 844, rows = 1, total = 0;
    const ponto = (i) => {
      const x = Math.floor(i / rows) * 5, y = i % rows * 5;
      ctx.clearRect(x, y, 2, 2);
      ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.7})`;
      ctx.fillRect(x, y, 2, 2);
    };
    const resize = () => {
      w = c.width = c.parentElement.clientWidth;
      c.height = h;
      rows = Math.ceil(h / 5);
      total = Math.ceil(w / 5) * rows;
      for (let i = 0; i < total; i++) ponto(i);
    };
    resize();
    const obs = new ResizeObserver(() => c.parentElement.clientWidth !== w && resize());
    obs.observe(c.parentElement);
    const pulsar = () => {
      const agora = performance.now(), dt = Math.min((agora - last) / 1e3, 0.2);
      last = agora;
      if (!document.hidden) for (let k = total * 0.12 * dt; k > 0; k--) ponto(Math.floor(Math.random() * total));
    };
    const parado = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const vista = new IntersectionObserver(([e]) => {
      clearInterval(timer);
      last = performance.now();
      if (e.isIntersecting && !parado) timer = setInterval(pulsar, 50);
    });
    vista.observe(c);
    return () => {
      clearInterval(timer);
      vista.disconnect();
      obs.disconnect();
    };
  }, []);
  return <div className='pixels'><canvas ref={ref} /></div>;
}

const conversations = [
  [["Resume minhas conversas de hoje e responde quem perguntou preço.", "Vou ler o seu WhatsApp e preparar os rascunhos."], ["Pode mandar.", "Enviado para a Ana, pelo seu número. ✓✓"]],
  [["As mensagens de hoje saíram?", "Saíram. Cada uma foi aprovada por você e entregue pelo seu número, dentro do limite de 30 por hora."], ["E o áudio pra Ana?", "Gravado com a sua voz e entregue. O evento já está no seu servidor e nas suas ferramentas conectadas."], ["Dá pra mandar sem eu aprovar?", "Só se você ligar o modo automático. Por padrão, todo envio vira rascunho e espera o seu “pode mandar”."]],
  [["Quanto da minha voz clonada eu já usei?", "7.400 de 20.000 caracteres este mês, cerca de 7 minutos de áudio. Ainda sobram uns 13 minutos."], ["Quais áudios saíram hoje?", "Três, todos com a sua voz: Ana (horário), Bruno (entrega) e Carla (orçamento). Cada um aprovado por você."], ["E se eu não quiser clonar a minha voz?", "Tudo bem. Eu mando texto no seu estilo e transcrevo os áudios que você recebe."]],
  [["Liga o atendente para responder dúvidas de preço com base no nosso cardápio.", "Ligado. Ele responde com a sua base de conhecimento, só no horário que você escolheu."], ["E se o cliente pedir para falar comigo?", "Ele passa a conversa para você e fica quieto nela por 12 horas."], ["Ele finge ser eu?", "Não. Se perguntarem, ele sempre diz que é uma IA."]],
  [["Marca a Júlia sexta às 15h e manda o convite.", "Sexta às 15h está livre. O rascunho do convite está pronto, com o arquivo .ics."], ["E o Bruno, que pediu quinta às 10h?", "Quinta às 10h bate com a reunião da equipe. Sugiro 11h."], ["Pode ser. Me lembra uma hora antes.", "Feito. Marquei o Bruno às 11h e o lembrete para as 10h."]],
];
function Agent({ tab, time }) {
  let stage = tab === 1 ? Math.min(2, Math.floor(time / 3e3)) : tab === 2 ? Math.min(2, Math.floor(time / 3e3)) : tab === 3 ? Math.min(2, Math.floor(time / 2700)) : Math.min(2, Math.floor(time / 3500));
  let items = tab === 0 ? conversations[0].slice(0, time > 4500 ? 2 : 1) : tab === 4 ? conversations[4].slice(0, stage + 1) : [conversations[tab][stage]];
  return <div className='agent'><div className='agent-head'>Seu assistente<span><i />WhatsApp conectado</span></div><div className={"conversation " + (tab === 2 ? "analytics-conversation" : "")}>{items.map((m, i) => <div key={m[0]} className='exchange'><div className='prompt'>{m[0]}</div><div className={"reply " + (time > 800 || i > 0 ? "shown" : "")}>{tab !== 0 && <span className='check'>✓</span>}<span>{m[1]}</span></div>{tab === 0 && i === 0 && <div className='checklist'>{["Ler as conversas de hoje", "Resumir o que importa", "Rascunho no seu estilo"].map((n, j) => <div key={n} className={time > 1100 + j * 650 ? "done" : ""}><i>✓</i>{n}</div>)}</div>}</div>)}</div><div className='composer'>Peça ao seu assistente…<span>→</span></div></div>;
}

function Phone({ i, time }) {
  const sent = time > 5500;
  return <div className={"flow-node node-" + i + " " + (time > i * 700 ? "visible" : "")}><div className='node-label'><span>0{i + 1}</span>{["Resumo do dia", "Rascunho no seu estilo", "Enviado ✓✓"][i]}</div><div className={"phone " + (i === 2 && time > 3500 ? "highlight" : "")}><div className='phone-status'><span>9:41</span><span>••• ▰</span></div>{i === 0 ? <><div className='welcome-art'><div className='summary-art'><b>14</b><small>conversas hoje</small><em>3 sem resposta</em></div><span>✦ Feito pelo seu assistente</span></div><div className='phone-body'><small className='eyebrow'>HOJE, 18:40</small><h3>Seu dia, em um minuto.</h3><p>3 conversas sem resposta há mais de 2 h: Ana (orçamento), Bruno (entrega) e Carla (horário).</p><div className='phone-cta'>Responder agora <span>→</span></div></div></> : i === 1 ? <div className='phone-body personalize'><div className='step-dots'><i /><i /><i /></div><h3>Rascunho no seu estilo.</h3><p>Para Ana, que pediu o orçamento.</p><div className='portraits'><div><div className='bubble-art'><span>Oi Ana! Segue o orçamento 😊 qq dúvida me chama</span></div><span>Seu estilo <b>✓</b></span></div><div><div className='bubble-art'><span>Prezada Ana, segue o orçamento solicitado.</span></div><span>Formal</span></div></div><div className='choice'>Mandar como áudio <span>♪</span></div><div className='phone-cta'>Revisar <span>→</span></div></div> : <div className='phone-body paywall'><div className='spark'><Spark /></div><h3>Só sai com o seu <em>ok.</em></h3><p>Nada é enviado sem você aprovar.</p><div className='benefits'>✓ Escrito no seu estilo<br />✓ Até 30 envios por hora</div><div className={"plan " + (sent ? "trial" : "")}>{sent && <small>Enviado ✓✓</small>}<strong>Para: Ana</strong><span>Oi Ana! Segue o orçamento 😊</span><i>●</i></div><div className='monthly'>Áudio com a sua voz <span>0:12</span></div><div className='phone-cta'>{sent ? "Enviado ✓✓" : "Pode mandar"} <span>→</span></div><small className='terms'>{sent ? "Entregue pelo seu número às 18:42" : "Você aprova cada envio"}</small></div>}</div>{i < 2 && <span className='flow-arrow'>→</span>}</div>;
}
function Builder({ time }) {
  return <div className='builder-canvas'><div className='rail'><span><img src={A + "plus.svg"} alt='' /></span><span><img src={A + "layers.svg"} alt='' /></span><span><img src={A + "product.svg"} alt='' /></span><span><img src={A + "palette.svg"} alt='' /></span></div><div className='canvas-tools'><span><img src={A + "cursor.svg"} alt='' /></span><span><img src={A + "flow.svg"} alt='' /></span><span>‹/›</span></div><div className='flow'>{[0, 1, 2].map((i) => <Phone key={i} i={i} time={time} />)}</div><footer><span><i />{time > 5500 ? "Tudo aprovado e enviado" : "Preparando seus rascunhos"}</span><span>Ajustar · 100%</span></footer></div>;
}

function Chart() {
  return <svg className='chart' viewBox='0 0 320 140' preserveAspectRatio='none'><g stroke='#eeeaf7' strokeWidth='1'>{[15, 65, 115].map((y) => <path key={y} d={"M25 " + y + "H315"} />)}</g><g fontSize='7' fill='#958b9c'><text x='0' y='9'>20 mil</text><text x='0' y='65'>10 mil</text><text x='0' y='118'>0</text><text x='27' y='135'>dia 1</text><text x='100' y='135'>dia 8</text><text x='175' y='135'>dia 15</text><text x='245' y='135'>dia 22</text></g><path d='M28 112 L90 98 L150 84 L210 72 L257 60 V115 H28Z' fill='#f6f2ff' /><path className='draw-line' d='M28 112 L90 98 L150 84 L210 72 L257 60' fill='none' stroke='#8c63ff' strokeWidth='2' /><path d='M257 60 L315 47' fill='none' stroke='#8c63ff' strokeWidth='2' strokeDasharray='5 4' /><path d='M257 15V115' stroke='#e2d9f4' strokeDasharray='3 4' /></svg>;
}
/* Onda de áudio da voz clonada: barras com alturas fixas e animação leve. */
const bars = Array.from({ length: 56 }, (_, i) => Math.round(10 + Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.21)) * 46 + (i % 3) * 4));
function Waveform() {
  return <svg className='chart waveform' viewBox='0 0 320 140' preserveAspectRatio='none' aria-hidden='true'><path d='M0 70H320' stroke='#eeeaf7' strokeWidth='1' />{bars.map((h, i) => <rect key={i} x={4 + i * 5.6} y={70 - h / 2} width='2.6' height={h} rx='1.3' fill={i < 34 ? "#8c63ff" : "#d9cdfb"} style={{ animationDelay: (i % 14) * 0.09 + "s" }} />)}</svg>;
}
function Analytics({ time }) {
  return <div className='analytics-grid'><div className='metric-card'><h4>Voz clonada este mês</h4><div className='metric-number'>7.400 <small>de 20.000 caracteres <em>37%</em></small></div><div className='legend'>━ Usado　┄ No ritmo atual</div><Chart /></div><div className='metric-card'><h4>Último áudio</h4><div className='country-legend'>{["Para: Ana", "Sua voz", "0:12", "ElevenLabs", "Aprovado", "Entregue ✓✓"].map((n, i) => <span key={n}><i style={{ background: ["#8557ff", "#4da5f9", "#3fa78d", "#e69e4b", "#d172a4", "#8995b6"][i] }} />{n}</span>)}</div><Waveform /></div><div className={"metric-card " + (time > 3e3 && time < 6e3 ? "focused" : "")}><h4>Áudios enviados</h4><div className='metric-number'>31 <small>este mês, todos aprovados por você <em>✓</em></small></div><div className='funnel-chart'>{[["Semana 1", "9", "áudios", 75], ["Semana 2", "12", "áudios", 100], ["Semana 3", "7", "áudios", 58], ["Semana 4", "3", "até agora", 25]].map((x) => <div key={x[0]}><small>{x[0]}</small><b>{x[1]}</b><small>{x[2]}</small><i style={{ height: x[3] * 1.01 + "px" }} /></div>)}</div></div><div className={"metric-card " + (time > 6e3 ? "focused" : "")}><h4>Áudios de hoje <span>✦ sua voz</span></h4><small>Voz clonada · Aprovados por você</small><table className='cohort'><thead><tr>{["Para", "Assunto", "Duração", "Voz", "Status"].map((t) => <th key={t}>{t}</th>)}</tr></thead><tbody>{[["Ana", "Horário", "0:12", "Clonada", "✓✓"], ["Bruno", "Entrega", "0:08", "Clonada", "✓✓"], ["Carla", "Orçamento", "0:21", "Clonada", "✓✓"]].map((r) => <tr key={r[0]}>{r.map((n, i) => <td key={i}>{n}</td>)}</tr>)}</tbody></table></div></div>;
}

const ico = (nome) => INTEGRACOES.find((x) => x.nome === nome)?.icone || null;
function Infra({ time }) {
  return <div className='infra-scene'><svg className='wires' viewBox='0 0 740 450'><g fill='none' stroke='#d4c6ff' strokeWidth='1.4'>{[0, 5, 10].map((n) => <g key={n}><path d={"M170 " + (165 + n) + "H210Q220 " + (165 + n) + " 230 " + (155 + n) + "L250 " + (145 + n) + "H290"} /><path d={"M450 " + (145 + n) + "H480L510 " + (165 + n) + "H560"} /><path d={"M170 " + (210 + n) + "H210L230 " + (195 + n) + "H290"} /><path d={"M450 " + (195 + n) + "H480L510 " + (210 + n) + "H560"} /><path d={"M330 240V265Q330 275 320 275H130Q120 275 120 285V325"} /><path d={"M400 240V265L420 275H490L510 290V325"} /></g>)}</g><circle r='3' fill='#9972ff'><animateMotion dur='3s' repeatCount='indefinite' path='M170 165H210L250 145H290' /></circle><circle r='3' fill='#9972ff'><animateMotion dur='4s' repeatCount='indefinite' path='M450 145H480L510 165H560' /></circle></svg><div className='infra-top'><div className='infra-card app-card'><h4>▣ Seus assistentes</h4><small>Um conector MCP <em>✓ conectado</em></small><code>⌘ ler_conversas()</code><div className='sdk-list'>{[["Claude", "/icons/claude.svg"], ["ChatGPT", null], ["Cursor", "/icons/cursor.svg"], ["Gemini", "/icons/googlegemini.svg"], ["Copilot", "/icons/githubcopilot.svg"], ["Windsurf", "/icons/windsurf.svg"], ["Perplexity", "/icons/perplexity.svg"], ["LM Studio", "/icons/lmstudio.svg"]].map(([s, src]) => <span key={s}><Brand src={src} n='chat' />{s}</span>)}</div></div><div className='marca-chip'><img src={MARCA.logo} alt={MARCA.nome} /><span>✓ Ler conversas</span><span>✓ Escrever no seu estilo</span><span>♪ Gravar com a sua voz</span><small>• Você aprova tudo</small></div><div className='infra-card stores'><h4>Seu WhatsApp</h4>{[["Instâncias próprias", null], ["Conexão por QR Code", null], ["WhatsApp", "/icons/whatsapp.svg"], ["WhatsApp Business", "/icons/whatsapp.svg"]].map(([s, src], i) => <div key={s} className={i === 0 ? "active" : ""}><Brand src={src} n='plug' />{s}<span>✓</span></div>)}</div></div><div className='infra-labels'><span>UM CONECTOR MCP ⠿</span><span>38 AÇÕES ⠿</span></div><div className='infra-bottom'><div className='infra-card server'><h4>▤ Seu servidor</h4><small>Eventos · HTTP com token</small>{[["mensagem_enviada", "✓ Entregue"], ["audio_gerado", "✓ Entregue"], ["rascunho_aprovado", "✓ Aprovado"]].map(([s, st]) => <div key={s}><code>{s}</code><span>{st}</span></div>)}</div><div className='infra-card tools'><h4>Suas ferramentas conectadas <small>{INTEGRACOES.length} integrações</small></h4><div>{[["ElevenLabs", "mic"], ["Fish Audio", "mic"], ["Kokoro", "wave"], ["Whisper", "text"], ["OpenRouter", "image"], ["Google Agenda", "calendar"], ["n8n", "zap"], ["Zapier", "zap"]].map(([s, n]) => <span key={s}><b><Brand src={ico(s)} n={n} /></b>{s}</span>)}</div></div></div><span className={"signal " + (time > 8e3 ? "billing" : "")}>{time > 1e4 ? "Modo automático desligado" : time > 5e3 ? "Áudio gravado com a sua voz" : "Mensagens entregues"}</span></div>;
}

function Experiments({ time }) {
  let s = Math.min(2, Math.floor(time / 2700));
  return <div className='experiment' key={s}><h2>{["Sua base de conhecimento", "Respondendo no seu horário", "Passa para você quando precisa"][s]}</h2><p>{["Atendente de IA · Fontes do seu negócio", "Conversa com cliente · Atendente ligado", "A cliente pediu para falar com uma pessoa"][s]}</p>{s === 0 ? <><div className='price-pair'><div><small>Texto colado por você</small><strong>Cardápio</strong><span>pratos, combos e preços</span></div><b>→</b><div className='new-price'><small>PDF enviado</small><strong>Tabela</strong><span>de entregas · 4 páginas</span><em>✓ Lida</em></div></div><div className='pushed'>Atendente pronto no seu número <span>2 fontes lidas</span></div><div className='store-pair'><span>◷ Horário <small>✓ 8h às 18h</small></span><span>☰ Quem pode ser respondido <small>✓ Sua lista</small></span></div></> : s === 1 ? <div className='audience'><h3>Maria · cliente <em>IA respondendo</em></h3><div className='audience-labels'>Mensagem<span>Quem</span></div>{[["C", "Quanto custa o combo família?", "Cliente"], ["IA", "R$ 89,90 e serve 4 pessoas.", "Atendente"]].map(([b, n, q]) => <div className='split' key={n}><b>{b}</b>{n}<span>{q}</span></div>)}<div className='other-users'>Grupos <span>Desligado · o atendente não responde</span></div></div> : <><div className='prediction-label'>⇄ Passagem para humano <span>pedido da cliente</span></div><small>O atendente fica quieto nesta conversa</small><div className='probability'><div><b>IA</b>Atendente nesta conversa<strong>Pausa</strong></div><div className='winner'><b>Você</b>Você assume a conversa<strong>12 h</strong></div><i /></div><div className='recommend'>✓ Se perguntarem, ele sempre diz que é uma IA<small>Só responde no horário que você escolheu · Grupos desligados</small></div></>}</div>;
}

function BellArt() {
  return <svg className='coin-art' viewBox='0 0 120 100' aria-hidden='true'><g stroke='#ceaa51' strokeWidth='1'><path d='M60 16c-15 0-24 12-24 27v17l-8 11h64l-8-11V43c0-15-9-27-24-27Z' fill='#efcb71' /><path d='M42 44c0-12 7-20 18-21' fill='none' stroke='#ffebad' strokeWidth='3' strokeLinecap='round' /><ellipse cx='60' cy='71' rx='32' ry='5' fill='#ffe8a3' /><path d='M52 79a8 8 0 0 0 16 0Z' fill='#eac56b' /><circle cx='60' cy='13' r='4' fill='#ffe4a0' /></g><path d='M97 26q7 8 0 17M103 19q12 15 0 31M23 26q-7 8 0 17M17 19q-12 15 0 31' fill='none' stroke='#ceaa51' strokeWidth='1.6' strokeLinecap='round' /></svg>;
}
function Acquisition({ time }) {
  const moved = time > 8e3;
  return <div className='acquisition-grid'><div className='acq-card match'><h3>Convite para a Júlia</h3><div className='match-pair'><div><small>✦ Seu pedido</small><div className='cal-tile ask'><span>Marca a Júlia sexta às 15h e manda o convite.</span></div><small>No seu assistente</small></div><b>→</b><div className={time > 1300 ? "matched" : ""}><strong>Reunião com a Júlia</strong><div className='cal-tile'><small>SEXTA</small><b>15:00</b><span>convite.ics</span></div><span className='tiny-cta'>Adicionar à agenda</span></div></div></div><div className='acq-card finance'><h3>◷ Lembretes</h3><p>Ele avisa você antes de cada compromisso.</p><div className='money'><small>✓ Lembrete marcado</small><strong>10:00</strong><small>1 h antes, no seu WhatsApp</small></div><BellArt /></div><div className='acq-card fox'><h3><span>⇄</span> Conflitos</h3><p>Ele confere a sua agenda antes de marcar.</p><div className='web-funnel'><div><div className='mini-head'>Quinta 10h</div><i /><i /><b /><small>Pedido</small></div><span>→</span><div><strong>10:00</strong><i /><i /><b>Ocupado</b><small>Conflito</small></div><span>→</span><div><em>✓</em><i /><i /><small>11:00 livre</small></div></div></div><div className='acq-card ads'><h3>◷ Esta semana <small>Agenda</small></h3><table><thead><tr><th>Dia</th><th>Hora</th><th>Com quem</th></tr></thead><tbody>{[["Quinta", "10:00", "Equipe"], ["Quinta", moved ? "11:00" : "—", "Bruno"], ["Sexta", "15:00", "Júlia"]].map((r) => <tr key={r[2]}>{r.map((n, i) => <td key={i}>{n}</td>)}</tr>)}</tbody></table><small className={moved ? "optimized" : ""}>✓ Sem conflitos na semana</small></div><div className='attribution'><b><img src='/icons/googlecalendar.svg' alt='' /> Google Agenda</b><span>Ou o convite .ics, que abre em qualquer agenda.</span><strong><small>Compromissos na semana</small>3</strong></div></div>;
}

function Showcase() {
  const [tab, setTab] = useState(0), [manual, setManual] = useState(false), [time, setTime] = useState(0);
  const start = useRef(performance.now()), swipe = useRef(null), raiz = useRef(null);
  const visivel = useNaTela(raiz);
  useEffect(() => {
    start.current = performance.now();
    setTime(0);
    if (!visivel) return;
    let timer = setInterval(() => setTime(performance.now() - start.current), 100);
    return () => clearInterval(timer);
  }, [tab, visivel]);
  useEffect(() => {
    if (manual || !visivel) return;
    let timer = setTimeout(() => setTab((t) => (t + 1) % 5), durations[tab]);
    return () => clearTimeout(timer);
  }, [tab, manual, visivel]);
  const select = (i) => {
    setManual(true);
    setTab(i);
  };
  const s3 = Math.min(2, Math.floor(time / 2700));
  return <div className='showcase' ref={raiz} style={{ "--duration": durations[tab] + "ms" }}><div className='tablist' role='tablist' aria-label='O que o conector faz'>{tabs.map((n, i) => <button key={n} role='tab' aria-selected={tab === i} className={tab === i ? "active" : ""} onClick={() => select(i)} onKeyDown={(e) => {
    if (e.key === "ArrowRight") select((tab + 1) % 5);
    if (e.key === "ArrowLeft") select((tab + 4) % 5);
  }}>{n}{tab === i && <i key={manual ? "manual" : tab} className={manual ? "full" : "progress"} />}</button>)}</div><div className='panel' role='tabpanel' onPointerDown={(e) => {
    if (e.pointerType === "touch") swipe.current = { x: e.clientX, y: e.clientY };
  }} onPointerUp={(e) => {
    let p = swipe.current;
    if (p && Math.abs(e.clientX - p.x) > 40 && Math.abs(e.clientX - p.x) > Math.abs(e.clientY - p.y) * 2) select((tab + (e.clientX < p.x ? 1 : 4)) % 5);
    swipe.current = null;
  }}><div className='windows' key={tab}><Agent tab={tab} time={time} /><div className={"dashboard dashboard-" + tab}><div className='dashboard-head'><Mark />{tab === 0 ? <><span className='muted'>Seu WhatsApp　 /</span><strong>{titles[tab]}</strong></> : tab === 3 ? <><span className='muted'>{s3 > 0 ? "Conversas" : "Atendente de IA"}　 /</span><strong>{s3 > 0 ? "Maria" : titles[tab]}</strong></> : <strong>{titles[tab]}</strong>}{tab === 0 ? <span className='publish'>Pode mandar</span> : <span className='live'>{tab === 3 ? ["Pronto", "Respondendo", "Com você"][s3] : tab === 4 ? time > 8e3 ? "Convite pronto" : "Conferindo a sua agenda" : tab === 1 ? "• Conectado" : "• Voz ativa"}</span>}</div>{tab === 0 ? <Builder time={time} /> : tab === 1 ? <Infra time={time} /> : tab === 2 ? <Analytics time={time} /> : tab === 3 ? <Experiments time={time} /> : <Acquisition time={time} />}</div></div></div></div>;
}

export default function App() {
  return <><Header /><main id='produto'><div className='hero-copy'><a className='announcement' href='#planos'><span>Novo</span>Voz clonada no plano Tudo pronto <i>›</i></a><div className='intro'><h1>Seu WhatsApp com IA<br /><span className='gradient'>e com a sua</span><span className='hero-icon'><Mark /></span><span className='apps'>voz</span></h1><div className='intro-right'><p>Peça ao assistente que você já usa e ele lê, resume e responde o seu WhatsApp, no seu estilo e com a sua voz. Nada sai sem você aprovar.</p><div className='hero-actions'><BotaoMetal href={LINKS.assinar} tamanho='md' chacoalhar>Assinar por R$ 49,90/mês <Seta /></BotaoMetal><a className='button' href={LINKS.conectar}>Ver como conectar</a></div></div></div></div><div className='hero-band' id='como-funciona'><div className='aurora' /><Pixels /><div className='notch'><svg viewBox='0 0 63.436 49.48'><path d='M0 0C10.626 0 20.459 5.621 25.851 14.777L37.585 34.703C42.977 43.859 52.81 49.48 63.436 49.48V0Z' /></svg><p><span><Spark /></span>Feito para você e para o seu assistente</p><svg viewBox='0 0 64.584 49.48'><path d='M0 49.48C10.202 49.48 19.704 44.296 25.226 35.717L39.358 13.763C44.88 5.184 54.382 0 64.584 0H0Z' /></svg></div><div className='art'><Showcase /></div><div className='hero-fade' /></div></main><div className='viewport-frost' aria-hidden='true'>{[0, 1, 2, 3].map((i) => <span key={i} style={{ backdropFilter: `blur(${[0.3, 1, 3, 7][i]}px)`, maskImage: ["linear-gradient(transparent,black 25% 50%,transparent 75%)", "linear-gradient(transparent 25%,black 50% 75%,transparent)", "linear-gradient(transparent 50%,black 75% 100%)", "linear-gradient(transparent 75%,black)"][i] }} />)}</div></>;
}

export { Header };
