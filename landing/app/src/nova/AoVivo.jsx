// "Veja funcionando": quatro situações reais, com o assistente de um lado e o WhatsApp do cliente do outro.
// Só mostra o que o conector faz de verdade (ver src/tools no repositório). Nomes e números são de exemplo.
import { useMemo, useState } from "react";
import { Assistente, useRoteiro, Zap } from "./Conversa.jsx";

const CENAS = [
  {
    id: "resumo",
    aba: "Resumir o dia",
    linha: "Saiba quem espera resposta sem abrir conversa por conversa.",
    contato: { nome: "Bruno" },
    passos: [
      { k: 1, lado: "zap", tipo: "entra", texto: "Bom dia! Meu pedido sai hoje?", hora: "09:12", ms: 0 },
      { k: 2, lado: "ia", tipo: "eu", texto: "Resume minhas conversas de hoje. Quem está sem resposta?", ms: 900 },
      { k: 3, lado: "ia", tipo: "faz", texto: "Lendo as conversas de hoje", ms: 1100 },
      { k: 4, lado: "ia", tipo: "lista", itens: [["Bruno", "Quer saber se o pedido sai hoje", "há 2 h"], ["Ana", "Pediu o orçamento", "há 1 h"], ["Júlia", "Quer marcar uma reunião", "há 20 min"]], ms: 1700 },
      { k: 5, lado: "ia", tipo: "eu", texto: "Fala pro Bruno que sai às 16h.", ms: 2600 },
      { k: 6, lado: "ia", tipo: "rascunho", titulo: "Rascunho para o Bruno", texto: "Oi Bruno! Sai hoje sim, às 16h. Te aviso quando estiver a caminho 👍", ms: 1400 },
      { k: 7, lado: "zap", tipo: "sai", texto: "Oi Bruno! Sai hoje sim, às 16h. Te aviso quando estiver a caminho 👍", hora: "11:20", ms: 2400 },
    ],
  },
  {
    id: "voz",
    aba: "Responder em áudio",
    linha: "Você escreve uma frase. O cliente ouve a sua voz.",
    contato: { nome: "Ana" },
    passos: [
      { k: 1, lado: "zap", tipo: "entra", texto: "Esse plano serve pra minha loja? Tô na dúvida 😅", hora: "15:40", ms: 0 },
      { k: 2, lado: "ia", tipo: "eu", texto: "Responde a Ana em áudio: serve sim, e eu ajudo a configurar.", ms: 1000 },
      { k: 3, lado: "ia", tipo: "faz", texto: "Gravando com a sua voz", ms: 1100 },
      { k: 4, lado: "ia", tipo: "rascunho", titulo: "Áudio para a Ana, 8 segundos", audio: 5, texto: "Oi Ana! Serve sim, viu? E fica tranquila que eu te ajudo a configurar tudo.", ms: 1900 },
      { k: 5, lado: "zap", tipo: "audio", s: 8, dur: "0:08", hora: "15:42", ms: 2900, status: "gravando áudio…" },
      { k: 6, lado: "zap", tipo: "entra", texto: "Amei o áudio! Pode fechar então 💜", hora: "15:43", ms: 3300 },
    ],
  },
  {
    id: "agenda",
    aba: "Marcar na agenda",
    linha: "Ele confere conflito, manda o convite e lembra você antes.",
    contato: { nome: "Júlia" },
    passos: [
      { k: 1, lado: "zap", tipo: "entra", texto: "Consegue falar comigo na sexta à tarde?", hora: "10:05", ms: 0 },
      { k: 2, lado: "ia", tipo: "eu", texto: "Marca a Júlia sexta às 15h e manda o convite.", ms: 1000 },
      { k: 3, lado: "ia", tipo: "faz", texto: "Conferindo a sua agenda", ms: 1100 },
      { k: 4, lado: "ia", tipo: "fala", texto: "Sexta às 15h está livre. Marquei e vou lembrar você 1 hora antes.", ms: 1600 },
      { k: 5, lado: "ia", tipo: "rascunho", titulo: "Convite para a Júlia", texto: "Oi Júlia! Sexta às 15h então. Segue o convite pra sua agenda 📅", ms: 1500 },
      { k: 6, lado: "zap", tipo: "sai", texto: "Oi Júlia! Sexta às 15h então. Segue o convite pra sua agenda 📅", hora: "10:07", ms: 2400 },
      { k: 7, lado: "zap", tipo: "entra", texto: "Perfeito, até sexta!", hora: "10:08", ms: 1900 },
    ],
  },
  {
    id: "atendente",
    aba: "Atender sozinho",
    linha: "No horário e com as regras que você definir.",
    contato: { nome: "Maria" },
    passos: [
      { k: 1, lado: "ia", tipo: "eu", texto: "Liga o atendente automático com base no nosso cardápio.", ms: 0 },
      { k: 2, lado: "ia", tipo: "faz", texto: "Lendo o cardápio em PDF", ms: 1200 },
      { k: 3, lado: "ia", tipo: "fala", texto: "Ligado. Respondo com base no cardápio e chamo você quando não souber.", ms: 1700 },
      { k: 4, lado: "zap", tipo: "entra", texto: "Quanto custa o combo família?", hora: "19:31", ms: 1700 },
      { k: 5, lado: "zap", tipo: "sai", texto: "Oi Maria! O combo família sai por R$ 89,90 e serve 4 pessoas.", hora: "19:31", ms: 1900, status: "digitando…" },
      { k: 6, lado: "zap", tipo: "entra", texto: "Quero falar com uma pessoa, por favor", hora: "19:33", ms: 2300 },
      { k: 7, lado: "ia", tipo: "fala", texto: "A Maria pediu para falar com você. Parei de responder nessa conversa.", ms: 1400 },
    ],
  },
];

export function AoVivo() {
  const [i, setI] = useState(0);
  const [manual, setManual] = useState(false);
  const [volta, setVolta] = useState(0);
  const cena = CENAS[i];
  const [alvo, n] = useRoteiro(cena.passos, {
    chave: cena.id + volta,
    inicio: 3,
    aoFim: () => (manual ? setVolta((v) => v + 1) : setI((v) => (v + 1) % CENAS.length)),
  });
  const vistos = useMemo(() => cena.passos.slice(0, n), [cena, n]);
  const seguinte = cena.passos[n];
  const escolher = (j) => {
    setManual(true);
    setI(j);
    setVolta((v) => v + 1);
  };

  return (
    <section className="nv-vivo" id="como-funciona" aria-labelledby="nv-vivo-titulo">
      <div className="nv-largura">
        <div className="nv-topo">
          <h2 id="nv-vivo-titulo">Você pede em uma frase. Ele resolve no WhatsApp.</h2>
          <p>Escolha uma situação e acompanhe os dois lados da conversa.</p>
        </div>
        <div className="nv-vivo-grade">
          <div className="nv-abas" role="tablist" aria-label="Situações">
            {CENAS.map((c, j) => (
              <button key={c.id} type="button" role="tab" id={"aba-" + c.id} aria-selected={i === j} aria-controls="nv-palco" className={i === j ? "ativa" : ""} onClick={() => escolher(j)}>
                <b>{c.aba}</b>
                <small>{c.linha}</small>
                <i style={{ transform: `scaleX(${i === j ? n / c.passos.length : 0})` }} />
              </button>
            ))}
          </div>
          <div className="nv-palco" id="nv-palco" role="tabpanel" aria-labelledby={"aba-" + cena.id} ref={alvo}>
            <p className="nv-so-leitor">{cena.linha}</p>
            <div className="nv-palco-dentro" aria-hidden="true" key={cena.id + volta}>
              <Assistente passos={vistos.filter((p) => p.lado === "ia")} total={n === cena.passos.length} />
              <div className="nv-celular"><Zap contato={cena.contato} passos={vistos.filter((p) => p.lado === "zap")} status={seguinte?.status || ""} /></div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
