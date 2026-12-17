// Topo da página. Uma promessa, um botão e a prova: a conversa acontecendo no celular do cliente.
import { LINKS, PLANO } from "../site.js";
import { BotaoMetal, Seta } from "../vendas/BotaoMetal.jsx";
import { useRoteiro, Zap } from "./Conversa.jsx";

const PASSOS = [
  { k: 1, tipo: "entra", texto: "Oi! Consegue me mandar o orçamento ainda hoje?", hora: "14:02", ms: 0 },
  { k: 2, tipo: "pedido", texto: "Responde a Ana em áudio: mando até as 18h.", ms: 1500 },
  { k: 3, tipo: "audio", s: 6, dur: "0:06", hora: "14:03", ms: 2300 },
  { k: 4, tipo: "entra", texto: "Que rápido! Fico no aguardo 🙌", hora: "14:04", ms: 3600 },
];

export function Heroi() {
  const [alvo, n] = useRoteiro(PASSOS, { espera: 5200 });
  const vistos = PASSOS.slice(0, n);
  return (
    <main className="nv-heroi" id="produto">
      <div className="nv-heroi-grade">
        <div className="nv-heroi-texto">
          <h1>A IA responde o seu WhatsApp. <span>Com a sua voz.</span></h1>
          <p>Peça no Claude ou no ChatGPT e ele lê as conversas, escreve do seu jeito e manda áudio na sua voz. Nada sai sem o seu ok.</p>
          <div className="nv-acoes">
            <BotaoMetal href={LINKS.assinar} tamanho="lg" chacoalhar>Assinar por {PLANO.por}{PLANO.periodo} <Seta /></BotaoMetal>
            <a className="nv-secundario" href="#como-funciona">Ver funcionando</a>
          </div>
          <p className="nv-miudo">De <s>{PLANO.de}</s> por {PLANO.por}. 7 dias de garantia, sem fidelidade.</p>
        </div>

        <div className="nv-heroi-cena" ref={alvo} role="img" aria-label="Exemplo: a Ana pede um orçamento no WhatsApp, você pede a resposta ao seu assistente e ela recebe um áudio com a sua voz.">
          <div className="nv-celular" aria-hidden="true">
            <Zap contato={{ nome: "Ana" }} passos={vistos.filter((p) => p.tipo !== "pedido")} status={n === 2 ? "gravando áudio…" : ""} />
          </div>
          <div className={"nv-pedido" + (n >= 2 ? " on" : "")} aria-hidden="true">
            <small><img src="/icons/claude.svg" alt="" width="14" height="14" /> Você pede</small>
            <b>{PASSOS[1].texto}</b>
          </div>
          <div className={"nv-selo" + (n >= 3 ? " on" : "")} aria-hidden="true">Áudio com a sua voz, sem você gravar</div>
        </div>
      </div>
    </main>
  );
}
