// Peças da conversa ao vivo, usadas no topo e em "Veja funcionando".
// O roteiro anda sozinho enquanto está na tela e nunca prende a rolagem da página.
import { useEffect, useRef, useState } from "react";
import { MARCA } from "../site.js";

const semMovimento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* Anda pelo roteiro, um passo por vez, só com o bloco visível. Devolve quantos passos já apareceram. */
export function useRoteiro(passos, { chave = "", espera = 4200, inicio = 1, aoFim } = {}) {
  const alvo = useRef(null);
  const fim = useRef(aoFim);
  fim.current = aoFim;
  const [na, setNa] = useState(false);
  const [n, setN] = useState(inicio);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setNa(e.isIntersecting), { threshold: 0.25 });
    if (alvo.current) io.observe(alvo.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => setN(semMovimento() ? passos.length : inicio), [chave, passos, inicio]);
  useEffect(() => {
    if (!na || semMovimento()) return;
    const acabou = n >= passos.length;
    const t = setTimeout(
      () => {
        if (!acabou) setN(n + 1);
        else if (fim.current) fim.current();
        else setN(inicio);
      },
      acabou ? espera : passos[n].ms,
    );
    return () => clearTimeout(t);
  }, [na, n, passos, espera, inicio]);
  return [alvo, n];
}

const ONDA = [6, 11, 17, 9, 21, 14, 8, 18, 12, 23, 10, 16, 7, 13, 20, 9, 15, 8, 12, 6, 14, 19, 10, 7, 16, 11, 8, 5];
export function Onda({ segundos = 7, tocando = true }) {
  const barras = ONDA.map((h, i) => <i key={i} style={{ height: h }} />);
  return (
    <span className={"nv-onda" + (tocando ? " toca" : "")} style={{ "--s": segundos + "s" }}>
      <span>{barras}</span>
      <span className="nv-onda-cheia">{barras}</span>
    </span>
  );
}
const Play = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5A.8.8 0 0 0 8 5.2Z" /></svg>
);
const Vistos = () => (
  <svg viewBox="0 0 18 11" width="16" height="10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m1 6 3 3 6.5-7.5M7.5 8.2l.9.8L15.5 1.5" /></svg>
);

function Entra({ children, className = "" }) {
  return (
    <div className={"nv-entra " + className}>
      <div>{children}</div>
    </div>
  );
}

/* O lado do WhatsApp: o que o cliente vê no celular dele. */
export function Zap({ contato, passos, status }) {
  return (
    <div className="nv-zap">
      <div className="nv-zap-topo">
        <span className="nv-avatar">{contato.nome[0]}</span>
        <span>
          <b>{contato.nome}</b>
          <small className={status ? "vivo" : ""}>{status || "online"}</small>
        </span>
      </div>
      <div className="nv-zap-corpo">
        {passos.map((p) => (
          <Entra key={p.k} className={p.tipo === "entra" ? "dela" : "minha"}>
            {p.tipo === "audio" ? (
              <div className="nv-balao audio">
                <span className="nv-play"><Play /></span>
                <Onda segundos={p.s} />
                <span className="nv-balao-pe"><em>{p.dur}</em><em>{p.hora} <Vistos /></em></span>
              </div>
            ) : (
              <div className="nv-balao">
                {p.texto}
                <span className="nv-balao-hora">{p.hora} {p.tipo === "sai" && <Vistos />}</span>
              </div>
            )}
          </Entra>
        ))}
      </div>
    </div>
  );
}

/* O lado do assistente: o pedido da pessoa, o que ele fez e o rascunho esperando o ok. */
export function Assistente({ passos, total }) {
  const ultimo = passos[passos.length - 1];
  return (
    <div className="nv-ia">
      <div className="nv-ia-topo">
        <img src="/icons/claude.svg" alt="" width="18" height="18" />
        <b>Seu assistente</b>
        <span><i />WhatsApp conectado</span>
      </div>
      <div className="nv-ia-corpo">
        {passos.map((p) => (
          <Entra key={p.k} className={p.tipo}>
            {p.tipo === "eu" && <p className="nv-eu">{p.texto}</p>}
            {p.tipo === "faz" && (
              <p className={"nv-faz" + (p === ultimo && !total ? " agora" : "")}><img src={MARCA.logo} alt="" width="18" height="18" />{p.texto}</p>
            )}
            {p.tipo === "fala" && <p className="nv-fala">{p.texto}</p>}
            {p.tipo === "lista" && (
              <ul className="nv-lista">
                {p.itens.map(([nome, oque, quando]) => (
                  <li key={nome}><span className="nv-avatar">{nome[0]}</span><span><b>{nome}</b><small>{oque}</small></span><em>{quando}</em></li>
                ))}
              </ul>
            )}
            {p.tipo === "rascunho" && (
              <div className="nv-rascunho">
                <span className="nv-rascunho-topo">{p.titulo}</span>
                {p.audio && <span className="nv-rascunho-onda"><span className="nv-play"><Play /></span><Onda segundos={p.audio} /></span>}
                <p>{p.texto}</p>
                <span className="nv-botoes"><span className={passos.indexOf(p) < passos.length - 1 ? "ok" : ""}>Pode mandar</span><span>Ajustar</span></span>
              </div>
            )}
          </Entra>
        ))}
      </div>
    </div>
  );
}
