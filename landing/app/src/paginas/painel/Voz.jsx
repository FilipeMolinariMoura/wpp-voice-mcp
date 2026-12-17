// Treino da voz: a pessoa grava quatro trechos curtos, cada um é conferido na hora, e a voz criada fica em
// teste. Ela compara três jeitos de falar, ajusta se quiser e aprova. Antes disso nada muda nos envios.
import { useEffect, useRef, useState } from "react";
import { BotaoMetal } from "../../vendas/BotaoMetal.jsx";
import { CabecalhoCartao, Check, Microfone, api, formatarTempo, paraBase64 } from "./comum.jsx";
import { RECADO, medirArquivo } from "./medirFala.js";

const TRECHOS = [
  {
    nome: "Recado",
    dica: "Como se fosse para um cliente que você já conhece.",
    texto:
      "Oi! Tudo bem? Aqui sou eu. Recebi a sua mensagem agora há pouco e já estou vendo isso para você. Pode deixar que eu te respondo ainda hoje, combinado? Qualquer coisa, me chama por aqui.",
  },
  {
    nome: "Perguntas",
    dica: "Deixe a voz subir no fim de cada pergunta.",
    texto:
      "Deixa eu te perguntar uma coisa: você prefere de manhã ou no fim da tarde? E é para você ou para outra pessoa? Se eu separar agora, você consegue passar aqui amanhã? Me conta o que fica melhor!",
  },
  {
    nome: "História",
    dica: "Com energia, como quem conta uma novidade boa.",
    texto:
      "Você não vai acreditar no que aconteceu hoje! Cheguei cedo, achei que o dia ia ser parado, e quando vi já tinha gente esperando na porta. Foi uma correria, mas deu tudo certo. Saí de lá rindo à toa, juro!",
  },
  {
    nome: "Valores e datas",
    dica: "Com calma, para os números saírem claros.",
    texto:
      "Então ficou assim: são trezentos e cinquenta reais, em duas vezes sem juros. A entrega é na quinta-feira, dia vinte e três, às três e meia da tarde. O endereço é Rua das Flores, número cento e oitenta.",
  },
];
const FRASE = "Oi! Vi a sua mensagem. O orçamento fica em trezentos e cinquenta reais. Te mando amanhã cedo, tá?";
const VERSOES = [
  ["natural", "Natural", "O equilíbrio do dia a dia"],
  ["animada", "Animada", "Mais energia e variação"],
  ["calma", "Calma", "Mais firme e pausada"],
];
const FORMATOS = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export function CartaoVoz({ eu, recarregar }) {
  const { voz } = eu;
  const ativo = eu.cliente.estado === "ativo";
  const [modo, setModo] = useState(null); // gravar | ajustar
  if (!voz.disponivel) return null;
  const voltar = voz.clonada ? () => setModo(null) : undefined;
  const pronto = async () => {
    await recarregar();
    setModo(null);
  };
  return (
    <section id="voz" className={`pn-cartao${ativo ? "" : " pn-travado"}`}>
      <CabecalhoCartao numero={3} titulo="Sua voz" feito={voz.clonada} />
      {!ativo ? (
        <p className="pn-texto">
          Conecte o WhatsApp primeiro. Depois você grava quatro trechos curtos, ouve o resultado e aprova a sua voz.
        </p>
      ) : modo === "gravar" ? (
        <Gravacao restante={voz.restante} onPronto={pronto} onCancelar={() => setModo(null)} />
      ) : voz.emTeste || modo === "ajustar" ? (
        <Escolha voz={voz} onPronto={pronto} onRegravar={() => setModo("gravar")} onCancelar={voz.emTeste ? undefined : voltar} recarregar={recarregar} />
      ) : voz.clonada ? (
        <TesteDeVoz voz={voz} onRefazer={() => setModo("gravar")} onAjustar={() => setModo("ajustar")} />
      ) : (
        <Gravacao restante={voz.restante} onPronto={pronto} />
      )}
    </section>
  );
}

function Erro({ children }) {
  return children ? (
    <p className="pn-erro" role="alert">
      {children}
    </p>
  ) : null;
}

/* ------------------------------------------------------------ gravação */

function Gravacao({ restante, onPronto, onCancelar }) {
  const [trechos, setTrechos] = useState(() => TRECHOS.map(() => null)); // { blob, url, medida }
  const [atual, setAtual] = useState(0);
  const [gravando, setGravando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [conferindo, setConferindo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [consentimento, setConsentimento] = useState(false);
  const [arquivo, setArquivo] = useState(null);
  const [erro, setErro] = useState("");
  const nivel = useRef(null);
  const parar = useRef(() => {});
  const urls = useRef([]);

  useEffect(
    () => () => {
      parar.current(true);
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  const semChances = restante?.criacoes === 0;
  const prontos = trechos.filter((t) => t && !t.medida?.problema).length;
  const tudoPronto = prontos === TRECHOS.length || Boolean(arquivo);
  const trecho = TRECHOS[atual];
  const feito = trechos[atual];

  function novoUrl(blob) {
    const u = URL.createObjectURL(blob);
    urls.current.push(u);
    return u;
  }

  async function gravar() {
    setErro("");
    setArquivo(null);
    let stream;
    try {
      // Sem os filtros de chamada: eles deixam a voz abafada, e é o timbre que interessa aqui.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
      });
    } catch {
      return setErro("Não consegui usar o microfone. Libere o acesso no navegador ou envie um áudio pronto.");
    }
    const tipo = FORMATOS.find((t) => window.MediaRecorder?.isTypeSupported?.(t));
    const rec = new MediaRecorder(stream, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 128000 });
    const partes = [];
    const ctx = new AudioContext();
    const analisador = ctx.createAnalyser();
    analisador.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analisador);
    const dados = new Uint8Array(analisador.fftSize);
    const inicio = performance.now();
    let descartar = false;
    const relogio = setInterval(() => {
      analisador.getByteTimeDomainData(dados);
      let pico = 0;
      for (const v of dados) pico = Math.max(pico, Math.abs(v - 128));
      nivel.current?.style.setProperty("--nivel", String(Math.min(1, pico / 64)));
      const s = Math.floor((performance.now() - inicio) / 1000);
      setSegundos(s);
      if (s >= 45) parar.current();
    }, 60);
    parar.current = (fora = false) => {
      descartar ||= fora;
      clearInterval(relogio);
      if (rec.state !== "inactive") rec.stop();
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
      parar.current = () => {};
    };
    rec.ondataavailable = (e) => e.data.size && partes.push(e.data);
    rec.onstop = async () => {
      if (descartar) return;
      setGravando(false);
      setConferindo(true);
      const blob = new Blob(partes, { type: rec.mimeType || tipo || "audio/webm" });
      const medida = await medirArquivo(blob);
      const novo = { blob, url: novoUrl(blob), medida };
      setTrechos((l) => l.map((t, i) => (i === atual ? novo : t)));
      setConferindo(false);
    };
    rec.start(1000);
    setSegundos(0);
    setGravando(true);
  }

  function seguir() {
    const falta = trechos.findIndex((t, i) => i > atual && (!t || t.medida?.problema));
    const outro = trechos.findIndex((t) => !t || t.medida?.problema);
    setAtual(falta >= 0 ? falta : outro >= 0 ? outro : atual);
  }

  async function escolherArquivo(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 12_000_000) return setErro("Arquivo grande demais (máx. 12 MB).");
    setErro("");
    setConferindo(true);
    const medida = await medirArquivo(f);
    setConferindo(false);
    if (medida && medida.fala < 30) return setErro("O áudio precisa ter pelo menos 30 segundos de fala.");
    if (medida?.problema) return setErro(RECADO[medida.problema]);
    setArquivo({ blob: f, url: novoUrl(f), nome: f.name, medida });
  }

  async function criar() {
    if (!consentimento) return setErro("Confirme que a voz é sua e que autoriza a clonagem.");
    setEnviando(true);
    setErro("");
    try {
      const lista = arquivo ? [arquivo] : trechos;
      const amostras = await Promise.all(
        lista.map(async (t) => ({ audio: await paraBase64(t.blob), tipo: t.blob.type || "audio/mpeg" })),
      );
      const ruido = lista.some((t) => !t.medida || t.medida.ruido);
      await api("/voz", { metodo: "POST", corpo: { amostras, ruido, consentimento: true } });
      await onPronto();
    } catch (e) {
      setErro(e.message);
      setEnviando(false);
    }
  }

  if (semChances)
    return (
      <>
        <p className="pn-aviso">Você já usou as 3 criações de voz deste mês. As chances voltam no dia 1º.</p>
        {onCancelar && (
          <button type="button" className="pn-link" onClick={onCancelar}>
            Voltar
          </button>
        )}
      </>
    );

  return (
    <div className="pn-gravador">
      <p className="pn-texto">
        Grave quatro trechos de uns 15 segundos, num lugar quieto. Cada um mostra um jeito seu de falar, e é isso que
        deixa a voz natural.
      </p>
      <ol className="vz-passos">
        {TRECHOS.map((t, i) => {
          const r = trechos[i];
          const ok = r && !r.medida?.problema;
          return (
            <li key={t.nome}>
              <button
                type="button"
                className={(i === atual ? "atual" : "") + (ok ? " ok" : r ? " refazer" : "")}
                aria-current={i === atual ? "step" : undefined}
                disabled={gravando || conferindo || enviando}
                onClick={() => setAtual(i)}
              >
                <i>{ok ? <Check /> : i + 1}</i>
                {t.nome}
              </button>
            </li>
          );
        })}
      </ol>

      {!arquivo && (
        <div className={`vz-trecho${gravando ? " gravando" : ""}`}>
          <p className="vz-dica">{trecho.dica}</p>
          <p className="vz-texto">{trecho.texto}</p>
          {gravando ? (
            <div className="pn-gravando">
              <span className="pn-gravando-ponto" aria-hidden="true" />
              <span className="pn-tempo">{formatarTempo(segundos)}</span>
              <span ref={nivel} className="pn-nivel" aria-hidden="true">
                {Array.from({ length: 14 }, (_, i) => (
                  <i key={i} />
                ))}
              </span>
              <button type="button" className="pn-secundario" onClick={() => parar.current()} disabled={segundos < 5}>
                Terminei
              </button>
            </div>
          ) : conferindo ? (
            <p className="vz-conferindo" role="status">
              Conferindo a gravação…
            </p>
          ) : feito ? (
            <>
              <p className={feito.medida?.problema ? "vz-ruim" : "vz-bom"} role="status">
                {feito.medida?.problema ? RECADO[feito.medida.problema] : "Ficou boa: volume certo e som limpo."}
              </p>
              <audio className="pn-player" controls src={feito.url} />
              <div className="pn-acoes">
                {feito.medida?.problema ? (
                  <BotaoMetal tamanho="md" onClick={gravar}>
                    <Microfone /> Gravar de novo
                  </BotaoMetal>
                ) : (
                  <>
                    {!tudoPronto && (
                      <BotaoMetal tamanho="md" onClick={seguir}>
                        Próximo trecho
                      </BotaoMetal>
                    )}
                    <button type="button" className="pn-link" onClick={gravar} disabled={enviando}>
                      Gravar de novo
                    </button>
                  </>
                )}
              </div>
            </>
          ) : (
            <div className="pn-acoes">
              <BotaoMetal tamanho="md" onClick={gravar}>
                <Microfone /> Gravar este trecho
              </BotaoMetal>
              {prontos === 0 && (
                <label className="pn-secundario pn-arquivo">
                  Já tenho um áudio
                  <input type="file" accept="audio/*" onChange={escolherArquivo} />
                </label>
              )}
              {onCancelar && (
                <button type="button" className="pn-link" onClick={onCancelar}>
                  Cancelar
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {arquivo && (
        <div className="vz-trecho">
          <p className="vz-bom">{arquivo.nome}</p>
          <audio className="pn-player" controls src={arquivo.url} />
          <button type="button" className="pn-link" onClick={() => setArquivo(null)} disabled={enviando}>
            Tirar e gravar aqui
          </button>
        </div>
      )}

      {tudoPronto && (
        <div className="vz-criar">
          <label className="pn-consentimento">
            <input
              type="checkbox"
              checked={consentimento}
              onChange={(e) => (setConsentimento(e.target.checked), setErro(""))}
            />
            <span>Esta é a minha própria voz e eu autorizo a clonagem para os meus áudios no WhatsApp Voice MCP.</span>
          </label>
          <BotaoMetal tamanho="md" onClick={criar} desabilitado={enviando}>
            {enviando ? "Criando a sua voz…" : "Criar a minha voz"}
          </BotaoMetal>
          {restante && (
            <p className="pn-nota">
              {plural(restante.criacoes, "criação disponível", "criações disponíveis")} este mês. Você ouve antes de
              aprovar.
            </p>
          )}
        </div>
      )}
      <Erro>{erro}</Erro>
    </div>
  );
}

/* ------------------------------------------------------------ comparar, ajustar e aprovar */

const CONTROLES = [
  // A estabilidade é invertida na tela: para a direita, mais solta.
  ["estabilidade", "Expressão", "Mais estável", "Mais solta", 0.2, 0.8, true],
  ["semelhanca", "Semelhança", "Mais livre", "Mais parecida comigo", 0.5, 1, false],
  ["velocidade", "Ritmo", "Mais devagar", "Mais rápida", 0.85, 1.15, false],
];

function Escolha({ voz, onPronto, onRegravar, onCancelar, recarregar }) {
  const [texto, setTexto] = useState(FRASE);
  const [ajustes, setAjustes] = useState(voz.ajustes && !voz.emTeste ? voz.ajustes : voz.versoes.natural);
  const [ocupado, setOcupado] = useState(""); // nome da versão gerando, "aprovar" ou "descartar"
  const [tocando, setTocando] = useState("");
  const [previas, setPrevias] = useState(voz.restante?.previas ?? 0);
  const [erro, setErro] = useState("");
  const som = useRef(null);
  const guardadas = useRef(new Map());

  useEffect(
    () => () => {
      som.current?.pause();
      guardadas.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  const escolhida = VERSOES.find(([id]) => JSON.stringify(voz.versoes[id]) === JSON.stringify(ajustes))?.[0];

  async function ouvir(nome, a) {
    som.current?.pause();
    if (tocando === nome) return setTocando("");
    setTocando("");
    setAjustes(a);
    setErro("");
    const chave = JSON.stringify([texto.trim(), a]);
    const audio = (som.current = new Audio());
    audio.onended = () => setTocando("");
    try {
      if (!guardadas.current.has(chave)) {
        setOcupado(nome);
        const r = await api("/voz/previa", { metodo: "POST", corpo: { texto, ajustes: a }, bruto: true });
        guardadas.current.set(chave, URL.createObjectURL(await r.blob()));
        setPrevias((n) => Math.max(0, n - 1));
      }
      audio.src = guardadas.current.get(chave);
      setTocando(nome);
      await audio.play().catch(() => setTocando(""));
    } catch (e) {
      setErro(e.message);
    } finally {
      setOcupado("");
    }
  }

  async function agir(nome, caminho, corpo) {
    som.current?.pause();
    setOcupado(nome);
    setErro("");
    try {
      await api(caminho, { metodo: "POST", corpo });
      await (nome === "aprovar" ? onPronto() : recarregar());
    } catch (e) {
      setErro(e.message);
      setOcupado("");
    }
  }

  return (
    <div className="vz-escolha">
      <p className="pn-texto">
        {voz.emTeste ? (
          <>
            <b>Sua voz está pronta para ouvir.</b> Compare os três jeitos e aprove o mais parecido com você. Até lá, nada
            muda nos seus envios.
          </>
        ) : (
          "Ouça, ajuste e aprove. A voz atual continua valendo até você aprovar."
        )}
      </p>
      <label className="pn-campo">
        <span>Frase do teste</span>
        <input value={texto} maxLength={120} onChange={(e) => setTexto(e.target.value)} />
      </label>
      <div className="vz-versoes" role="group" aria-label="Jeitos de falar">
        {VERSOES.map(([id, nome, desc]) => (
          <button
            key={id}
            type="button"
            className={escolhida === id ? "escolhida" : ""}
            aria-pressed={escolhida === id}
            disabled={Boolean(ocupado) || texto.trim().length < 3}
            onClick={() => ouvir(id, voz.versoes[id])}
          >
            <i aria-hidden="true">{ocupado === id ? <span className="vz-gira" /> : tocando === id ? <Pausa /> : <Tocar />}</i>
            <b>{nome}</b>
            <small>{ocupado === id ? "Gerando…" : desc}</small>
          </button>
        ))}
      </div>
      <details className="vz-fino">
        <summary>Ajuste fino</summary>
        {CONTROLES.map(([campo, nome, esq, dir, min, max, inverte]) => {
          const v = inverte ? min + max - ajustes[campo] : ajustes[campo];
          return (
            <label key={campo} className="vz-controle">
              <b>{nome}</b>
              <input
                type="range"
                min={min}
                max={max}
                step="0.05"
                value={v}
                onChange={(e) => {
                  const x = Number(e.target.value);
                  setAjustes({ ...ajustes, [campo]: Math.round((inverte ? min + max - x : x) * 100) / 100 });
                }}
              />
              <span>
                <small>{esq}</small>
                <small>{dir}</small>
              </span>
            </label>
          );
        })}
        <button
          type="button"
          className="pn-secundario"
          disabled={Boolean(ocupado) || texto.trim().length < 3}
          onClick={() => ouvir("ajuste", ajustes)}
        >
          {ocupado === "ajuste" ? "Gerando…" : tocando === "ajuste" ? "Parar" : "Ouvir com este ajuste"}
        </button>
      </details>
      <div className="pn-acoes vz-fim">
        <BotaoMetal
          tamanho="md"
          desabilitado={Boolean(ocupado)}
          onClick={() => agir("aprovar", "/voz/aprovar", { ajustes })}
        >
          {ocupado === "aprovar" ? "Salvando…" : `Aprovar ${escolhida ? `a ${VERSOES.find(([i]) => i === escolhida)[1].toLowerCase()}` : "com este ajuste"}`}
        </BotaoMetal>
        {voz.restante?.criacoes > 0 && (
          <button type="button" className="pn-link" onClick={onRegravar} disabled={Boolean(ocupado)}>
            Gravar de novo
          </button>
        )}
        {voz.emTeste && voz.clonada && (
          <button type="button" className="pn-link pn-link-discreto" onClick={() => agir("descartar", "/voz/descartar", {})} disabled={Boolean(ocupado)}>
            Ficar com a voz atual
          </button>
        )}
        {onCancelar && (
          <button type="button" className="pn-link pn-link-discreto" onClick={onCancelar} disabled={Boolean(ocupado)}>
            Cancelar
          </button>
        )}
      </div>
      <p className="pn-nota">
        {previas > 0 ? plural(previas, "prévia disponível", "prévias disponíveis") + " este mês." : "As prévias voltam no dia 1º."} Ouvir
        de novo a mesma não conta, e nada disso sai do áudio do seu plano.
      </p>
      <Erro>{erro}</Erro>
    </div>
  );
}

/* ------------------------------------------------------------ voz aprovada */

function TesteDeVoz({ voz, onRefazer, onAjustar }) {
  const [texto, setTexto] = useState("Oi! Recebi sua mensagem, já te respondo com calma, tá?");
  const [gerando, setGerando] = useState(false);
  const [url, setUrl] = useState(null);
  const [erro, setErro] = useState("");

  async function ouvir(e) {
    e.preventDefault();
    setGerando(true);
    setErro("");
    try {
      const r = await api("/voz/teste", { metodo: "POST", corpo: { texto }, bruto: true });
      const u = URL.createObjectURL(await r.blob());
      setUrl(u);
      await new Audio(u).play().catch(() => {});
    } catch (err) {
      setErro(err.message);
    } finally {
      setGerando(false);
    }
  }

  return (
    <div className="pn-teste-voz">
      <div className="pn-conectado">
        <span className="pn-conectado-icone pn-icone-voz" aria-hidden="true">
          <Microfone />
        </span>
        <div>
          <b>Sua voz está valendo</b>
          <p>
            {voz.desde ? `Desde ${new Date(voz.desde).toLocaleDateString("pt-BR")}. ` : ""}Os áudios do assistente saem
            com ela.
          </p>
        </div>
      </div>
      <form className="pn-teste-form" onSubmit={ouvir}>
        <label className="pn-campo">
          <span>Teste: escreva uma frase e ouça</span>
          <input value={texto} maxLength={220} onChange={(e) => setTexto(e.target.value)} />
        </label>
        <button type="submit" className="pn-secundario" disabled={gerando || texto.trim().length < 3}>
          {gerando ? "Gerando…" : "Ouvir"}
        </button>
      </form>
      {url && <audio className="pn-player" controls src={url} />}
      <div className="pn-acoes vz-fim">
        <button type="button" className="pn-link" onClick={onAjustar}>
          Mudar o jeito de falar
        </button>
        <button type="button" className="pn-link pn-link-discreto" onClick={onRefazer}>
          Gravar de novo
        </button>
      </div>
      <Erro>{erro}</Erro>
    </div>
  );
}

const Tocar = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
    <path d="M8 5.500v13l11-6.500Z" />
  </svg>
);
const Pausa = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
    <path d="M7 5h3.500v14H7ZM13.500 5H17v14h-3.500Z" />
  </svg>
);
