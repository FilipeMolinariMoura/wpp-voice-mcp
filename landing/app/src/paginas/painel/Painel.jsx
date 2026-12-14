// Painel do cliente: entrar com código no e-mail, conectar o WhatsApp (QR Code), ligar no Claude ou no
// ChatGPT, clonar a voz, ver o uso do mês e cuidar da assinatura. Fala com o servidor do conector
// (mcp.prismax.tech/api/painel) com cookie de sessão; nada sensível fica no navegador.
import { useCallback, useEffect, useRef, useState } from "react";
import { AUTOR, MARCA, PLANO } from "../../site.js";
import { BotaoMetal } from "../../vendas/BotaoMetal.jsx";

const API = import.meta.env.VITE_PAINEL_API || "https://mcp.prismax.tech/api/painel";
const MCP_URL = "https://mcp.prismax.tech/mcp";

async function api(caminho, { metodo = "GET", corpo, bruto = false } = {}) {
  const r = await fetch(`${API}${caminho}`, {
    method: metodo,
    credentials: "include",
    headers: metodo === "GET" ? {} : { "content-type": "application/json", "x-wvm-painel": "1" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  if (bruto && r.ok) return r;
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false) {
    const e = new Error(j.erro || "Algo deu errado. Tente de novo.");
    e.status = r.status;
    throw e;
  }
  return j;
}

export default function Painel() {
  const [eu, setEu] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [semSessao, setSemSessao] = useState(false);
  const [falha, setFalha] = useState("");

  const recarregar = useCallback(async () => {
    try {
      const d = await api("/eu");
      setEu(d);
      setSemSessao(false);
      setFalha("");
    } catch (e) {
      if (e.status === 401) setSemSessao(true);
      else setFalha(e.message);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    recarregar();
  }, [recarregar]);

  async function sair() {
    await api("/sair", { metodo: "POST", corpo: {} }).catch(() => {});
    setEu(null);
    setSemSessao(true);
  }

  return (
    <div className="pn">
      <header className="pn-topo">
        <a href="/" className="pn-marca" aria-label={`${MARCA.nome}, voltar ao início`}>
          <img src={MARCA.wordmark} alt={MARCA.nome} width="190" height="28" />
        </a>
        {eu && (
          <div className="pn-conta">
            <span className="pn-avatar" aria-hidden="true">
              {(eu.cliente.nome || eu.cliente.email || "?").trim().charAt(0).toUpperCase()}
            </span>
            <span className="pn-conta-nome">{primeiroNome(eu.cliente.nome) || eu.cliente.email}</span>
            <button type="button" className="pn-link" onClick={sair}>
              Sair
            </button>
          </div>
        )}
      </header>

      <main className="pn-conteudo">
        {carregando ? (
          <Esqueleto />
        ) : semSessao ? (
          <Entrar onEntrou={recarregar} />
        ) : falha ? (
          <div className="pn-cartao pn-falha" role="alert">
            <h1>Não consegui abrir o painel</h1>
            <p>{falha}</p>
            <button type="button" className="pn-secundario" onClick={recarregar}>
              Tentar de novo
            </button>
          </div>
        ) : (
          <Dashboard eu={eu} recarregar={recarregar} />
        )}
      </main>

      <footer className="pn-rodape">
        <span>Precisa de ajuda?</span>
        <a href={AUTOR.instagram} target="_blank" rel="noopener noreferrer">
          Fale com a gente no Instagram
        </a>
        <span aria-hidden="true">·</span>
        <a href="/conector">Como funciona</a>
        <span aria-hidden="true">·</span>
        <a href="/termos">Termos</a>
        <span aria-hidden="true">·</span>
        <a href="/privacidade">Privacidade</a>
      </footer>
    </div>
  );
}

const primeiroNome = (n) => (n || "").trim().split(/\s+/)[0];

/* ------------------------------------------------------------------ entrar */

const ERROS_ENTRAR = {
  link: "Esse link já foi usado ou venceu. Peça um código novo.",
  google_sem_assinatura: "Não achamos assinatura com esse e-mail do Google. Use o e-mail da assinatura.",
  google_cancelado: "O login com Google foi cancelado.",
  google_erro: "Não deu para entrar com o Google. Tente de novo ou receba um código.",
};

function IconeGoogle() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}

function Entrar({ onEntrou }) {
  const params = new URLSearchParams(location.search);
  const [email, setEmail] = useState(() => {
    try {
      return sessionStorage.getItem("wvm_email") || "";
    } catch {
      return "";
    }
  });
  const [etapa, setEtapa] = useState("email");
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState(() => ERROS_ENTRAR[params.get("erro")] || "");
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    api("/entrar/opcoes")
      .then((r) => setGoogle(Boolean(r.google)))
      .catch(() => {});
  }, []);
  const [enviando, setEnviando] = useState(false);
  const campoCodigo = useRef(null);

  async function pedir(e) {
    e?.preventDefault();
    if (enviando) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErro("Confira o e-mail.");
    setEnviando(true);
    setErro("");
    try {
      await api("/entrar", { metodo: "POST", corpo: { email: email.trim() } });
      setEtapa("codigo");
      setTimeout(() => campoCodigo.current?.focus(), 50);
    } catch (err) {
      setErro(err.message);
    } finally {
      setEnviando(false);
    }
  }

  async function confirmar(e) {
    e.preventDefault();
    if (enviando) return;
    const c = codigo.replace(/\D/g, "");
    if (c.length !== 6) return setErro("O código tem 6 números.");
    setEnviando(true);
    setErro("");
    try {
      await api("/entrar/codigo", { metodo: "POST", corpo: { email: email.trim(), codigo: c } });
      history.replaceState(null, "", "/painel");
      await onEntrou();
    } catch (err) {
      setErro(err.message);
      setEnviando(false);
    }
  }

  return (
    <section className="pn-entrar">
      <div className="pn-cartao pn-entrar-cartao">
        <span className="pn-selo-marca" aria-hidden="true">
          <img src={MARCA.logo} alt="" width="40" height="40" />
        </span>
        {etapa === "email" ? (
          <form onSubmit={pedir} noValidate>
            <p className="pn-etapa">Painel do assinante</p>
            <h1>Entre no seu painel</h1>
            <p className="pn-lead">
              Use o e-mail da assinatura. Mandamos um código de 6 números, sem senha para lembrar.
            </p>
            {google && (
              <>
                <a className="pn-google" href={`${API}/google/inicio`}>
                  <IconeGoogle />
                  <span>Entrar com Google</span>
                </a>
                <p className="pn-ou">
                  <span>ou receba um código</span>
                </p>
              </>
            )}
            <label className="pn-campo">
              <span>E-mail</span>
              <input
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErro("");
                }}
                placeholder="voce@email.com"
                aria-invalid={erro ? "true" : undefined}
                autoFocus
              />
            </label>
            {erro && (
              <p className="pn-erro" role="alert">
                {erro}
              </p>
            )}
            <BotaoMetal tipo="submit" tamanho="md" largo desabilitado={enviando}>
              {enviando ? "Enviando…" : "Receber código"}
            </BotaoMetal>
            <p className="pn-nota">
              Ainda não assina? <a href="/assinar">Conheça o plano {PLANO.nome}</a>
            </p>
          </form>
        ) : (
          <form onSubmit={confirmar} noValidate>
            <p className="pn-etapa">Confira o seu e-mail</p>
            <h1>Digite o código</h1>
            <p className="pn-lead">
              Se <b>{email.trim()}</b> for de um assinante, o código chegou agora. Olhe também a caixa de spam.
            </p>
            <label className="pn-campo">
              <span>Código de 6 números</span>
              <input
                ref={campoCodigo}
                className="pn-codigo"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={7}
                value={codigo}
                onChange={(e) => {
                  setCodigo(e.target.value.replace(/[^\d ]/g, ""));
                  setErro("");
                }}
                placeholder="000000"
                aria-invalid={erro ? "true" : undefined}
              />
            </label>
            {erro && (
              <p className="pn-erro" role="alert">
                {erro}
              </p>
            )}
            <BotaoMetal tipo="submit" tamanho="md" largo desabilitado={enviando}>
              {enviando ? "Entrando…" : "Entrar"}
            </BotaoMetal>
            <div className="pn-entrar-acoes">
              <button type="button" className="pn-link" onClick={() => pedir()}>
                Mandar outro código
              </button>
              <button
                type="button"
                className="pn-link"
                onClick={() => {
                  setEtapa("email");
                  setCodigo("");
                  setErro("");
                }}
              >
                Trocar o e-mail
              </button>
            </div>
          </form>
        )}
      </div>
      <ul className="pn-entrar-garantias">
        <li>Sem senha: um código novo a cada acesso</li>
        <li>Você aprova cada mensagem antes de sair</li>
        <li>Cancele quando quiser, aqui mesmo</li>
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ dashboard */

const ESTADOS = {
  ativo: { rotulo: "Ativo", classe: "ok" },
  aguardando_conexao: { rotulo: "Falta conectar o WhatsApp", classe: "pendente" },
  aguardando_instancia: { rotulo: "Falta conectar o WhatsApp", classe: "pendente" },
  pago: { rotulo: "Falta conectar o WhatsApp", classe: "pendente" },
  suspenso: { rotulo: "Pausado: pagamento em aberto", classe: "alerta" },
  desativado: { rotulo: "Assinatura cancelada", classe: "off" },
};

function Dashboard({ eu, recarregar }) {
  const ativo = eu.cliente.estado === "ativo";
  const conectado = eu.whatsapp.estado === "conectado";
  const bloqueado = eu.cliente.estado === "suspenso" || eu.cliente.estado === "desativado";
  const estado = ESTADOS[eu.cliente.estado] || ESTADOS.pago;
  const passos = [
    { feito: ativo && conectado, rotulo: "Conectar o WhatsApp", alvo: "whatsapp" },
    {
      feito: ativo && (eu.conector.assistentes || []).length > 0,
      rotulo: "Ligar no seu assistente",
      alvo: "assistente",
    },
    { feito: eu.voz.clonada, rotulo: "Clonar a sua voz", alvo: "voz" },
  ];
  const feitos = passos.filter((p) => p.feito).length;

  return (
    <>
      <section className="pn-boas">
        <div>
          <p className="pn-etapa">Plano {PLANO.nome}</p>
          <h1>Olá{primeiroNome(eu.cliente.nome) ? `, ${primeiroNome(eu.cliente.nome)}` : ""}!</h1>
          <p className="pn-lead">
            {bloqueado
              ? eu.cliente.mensagem
              : feitos === 3
                ? "Está tudo pronto. Peça ao seu assistente: “resume minhas conversas de hoje”."
                : "Siga os passos abaixo. Leva uns 3 minutos e você só faz uma vez."}
          </p>
        </div>
        <span className={`pn-estado pn-estado-${estado.classe}`}>
          <i aria-hidden="true" />
          {estado.rotulo}
        </span>
      </section>

      {!bloqueado && (
        <ol className="pn-passos" aria-label="Seu progresso">
          {passos.map((p, i) => (
            <li key={p.alvo} className={p.feito ? "feito" : ""}>
              <a href={`#${p.alvo}`}>
                <span className="pn-passo-num" aria-hidden="true">
                  {p.feito ? <Check /> : i + 1}
                </span>
                <span>
                  {p.rotulo}
                  <small>{p.feito ? "Feito" : "Pendente"}</small>
                </span>
              </a>
            </li>
          ))}
        </ol>
      )}

      <div className="pn-grade">
        <div className="pn-coluna">
          <CartaoWhatsApp eu={eu} recarregar={recarregar} bloqueado={bloqueado} />
          <CartaoAssistente eu={eu} recarregar={recarregar} />
          <CartaoVoz eu={eu} recarregar={recarregar} />
        </div>
        <aside className="pn-coluna pn-lateral">
          <CartaoUso uso={eu.uso} />
          {eu.agenda && <CartaoAgenda ics={eu.agenda.ics} />}
          <CartaoAssinatura eu={eu} recarregar={recarregar} />
        </aside>
      </div>
    </>
  );
}

/* --------------------------------------------------------------- WhatsApp */

function CartaoWhatsApp({ eu, recarregar, bloqueado }) {
  const conectado = eu.whatsapp.estado === "conectado" && eu.cliente.estado === "ativo";
  const [modo, setModo] = useState("qr");
  const [qr, setQr] = useState(null);
  const [codigo, setCodigo] = useState(null);
  const [telefone, setTelefone] = useState("");
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState("");
  const [comemorar, setComemorar] = useState(false);
  const aberto = Boolean(qr || codigo);

  const gerar = useCallback(async (tel) => {
    setGerando(true);
    setErro("");
    try {
      const r = await api("/whatsapp/conectar", { metodo: "POST", corpo: tel ? { telefone: tel } : {} });
      if (tel) {
        setCodigo(r.codigo);
        setQr(null);
      } else {
        setQr(r.qr);
        setCodigo(null);
      }
    } catch (e) {
      setErro(e.message);
    } finally {
      setGerando(false);
    }
  }, []);

  // Enquanto o QR está na tela: confere a conexão a cada 3 s e troca o QR a cada 40 s.
  useEffect(() => {
    if (!aberto) return;
    let vivo = true;
    const conferir = setInterval(async () => {
      if (document.hidden) return;
      try {
        const s = await api("/whatsapp/estado");
        if (vivo && s.whatsapp === "conectado") {
          setQr(null);
          setCodigo(null);
          setComemorar(true);
          await recarregar();
        }
      } catch {
        // tenta de novo no próximo ciclo
      }
    }, 3000);
    const trocar = modo === "qr" ? setInterval(() => !document.hidden && gerar(), 40000) : null;
    return () => {
      vivo = false;
      clearInterval(conferir);
      if (trocar) clearInterval(trocar);
    };
  }, [aberto, modo, gerar, recarregar]);

  async function desconectar() {
    if (!confirm("Desconectar o WhatsApp? O assistente para de ler e enviar até você ler um QR Code novo.")) return;
    try {
      await api("/whatsapp/desconectar", { metodo: "POST", corpo: {} });
      await recarregar();
    } catch (e) {
      setErro(e.message);
    }
  }

  return (
    <section id="whatsapp" className="pn-cartao">
      <CabecalhoCartao numero={1} titulo="Seu WhatsApp" feito={conectado} />
      {conectado ? (
        <div className="pn-conectado">
          <span className="pn-conectado-icone" aria-hidden="true">
            <Whats />
          </span>
          <div>
            <b>{comemorar ? "Pronto! WhatsApp conectado." : "WhatsApp conectado"}</b>
            <p>
              {eu.cliente.telefone ? `Número ${eu.cliente.telefone}. ` : ""}O assistente lê e prepara as mensagens
              daqui.
            </p>
          </div>
          <button type="button" className="pn-link pn-link-discreto" onClick={desconectar}>
            Desconectar
          </button>
        </div>
      ) : bloqueado ? (
        <p className="pn-texto">{eu.cliente.mensagem}</p>
      ) : !aberto ? (
        <>
          <p className="pn-texto">
            Conecte o WhatsApp que você quer usar, do mesmo jeito que no WhatsApp Web. Seu celular continua funcionando
            normal.
          </p>
          {eu.whatsapp.estado === "desconectado" && eu.cliente.estado !== "pago" && (
            <p className="pn-aviso">O WhatsApp desconectou. Leia o QR Code de novo para voltar a funcionar.</p>
          )}
          <div className="pn-acoes">
            <BotaoMetal tamanho="md" onClick={() => (setModo("qr"), gerar())} desabilitado={gerando}>
              {gerando ? "Gerando QR Code…" : "Mostrar QR Code"}
            </BotaoMetal>
            <button type="button" className="pn-secundario" onClick={() => setModo("numero")}>
              Conectar pelo número
            </button>
          </div>
          {modo === "numero" && (
            <form
              className="pn-numero"
              onSubmit={(e) => {
                e.preventDefault();
                gerar(telefone);
              }}
            >
              <label className="pn-campo">
                <span>Número do WhatsApp, com DDD</span>
                <input
                  type="tel"
                  inputMode="tel"
                  value={telefone}
                  onChange={(e) => setTelefone(e.target.value)}
                  placeholder="(21) 98888-1234"
                />
              </label>
              <button type="submit" className="pn-secundario" disabled={gerando}>
                Gerar código
              </button>
            </form>
          )}
        </>
      ) : (
        <div className="pn-qr">
          <div className="pn-qr-imagem">
            {qr ? (
              <img src={qr} alt="QR Code para conectar o WhatsApp" width="232" height="232" />
            ) : (
              <div className="pn-codigo-pareamento" aria-label="Código de pareamento">
                {(codigo || "").split("").map((ch, i) => (
                  <span key={i}>{ch}</span>
                ))}
              </div>
            )}
            <span className="pn-qr-ao-vivo">
              <i aria-hidden="true" /> Esperando a leitura…
            </span>
          </div>
          <ol className="pn-qr-passos">
            <li>Abra o WhatsApp no celular.</li>
            <li>
              Toque em <b>Configurações</b> (iPhone) ou nos <b>⋮</b> (Android) e depois em{" "}
              <b>Dispositivos conectados</b>.
            </li>
            {qr ? (
              <li>
                Toque em <b>Conectar dispositivo</b> e aponte a câmera para o QR Code.
              </li>
            ) : (
              <li>
                Toque em <b>Conectar dispositivo</b>, depois em <b>Conectar com número de telefone</b>, e digite o
                código.
              </li>
            )}
            <li>Pronto: esta tela muda sozinha quando conectar.</li>
          </ol>
          <button
            type="button"
            className="pn-link pn-qr-fechar"
            onClick={() => {
              setQr(null);
              setCodigo(null);
            }}
          >
            Fechar
          </button>
        </div>
      )}
      {erro && (
        <p className="pn-erro" role="alert">
          {erro}
        </p>
      )}
    </section>
  );
}

/* -------------------------------------------------------------- assistente */

function CartaoAssistente({ eu, recarregar }) {
  const ativo = eu.cliente.estado === "ativo";
  const ligados = eu.conector.assistentes || [];
  const [aba, setAba] = useState("claude");
  return (
    <section id="assistente" className={`pn-cartao${ativo ? "" : " pn-travado"}`}>
      <CabecalhoCartao
        numero={2}
        titulo="Ligar no seu assistente"
        feito={ligados.length > 0}
        opcional={ativo ? "uma vez só" : undefined}
      />
      {!ativo ? (
        <p className="pn-texto">Conecte o WhatsApp primeiro. Depois este passo leva um minuto.</p>
      ) : (
        <>
          {ligados.length > 0 && (
            <p className="pn-ligados">
              <Check /> Já ligado em: <b>{ligados.join(", ")}</b>. Para usar em outro, siga os passos abaixo.
            </p>
          )}
          <div className="pn-abas" role="tablist">
            {[
              ["claude", "Claude"],
              ["code", "Claude Code"],
              ["chatgpt", "ChatGPT"],
              ["outros", "Outros"],
            ].map(([id, rotulo]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={aba === id}
                className={aba === id ? "ativa" : ""}
                onClick={() => setAba(id)}
              >
                {rotulo}
              </button>
            ))}
          </div>
          {aba === "claude" && (
            <>
              <ol className="pn-instrucoes">
                <li>
                  No Claude, abra <b>Personalizar › Conectores</b>.{" "}
                  <a href="https://claude.ai/customize/connectors" target="_blank" rel="noopener noreferrer">
                    Abrir no Claude ↗
                  </a>
                </li>
                <li>
                  Clique em <b>+</b> › <b>Adicionar conector personalizado</b>. Nome: <b>WhatsApp</b>. URL:
                  <Copiavel valor={MCP_URL} />
                </li>
                <li>
                  Clique em <b>Adicionar</b>, depois em <b>Conectar</b> e em <b>Autorizar</b>. Como você já entrou aqui,
                  é um clique só.
                </li>
                <li>
                  Numa conversa, ligue o WhatsApp em <b>+</b> › <b>Conectores</b>. Funciona também no app do celular,
                  inclusive por voz.
                </li>
              </ol>
              <p className="pn-nota">
                Este é o conector completo, com voz e envios. A versão do diretório do Claude é a essencial, que só lê e
                prepara respostas.
              </p>
            </>
          )}
          {aba === "code" && (
            <ol className="pn-instrucoes">
              <li>
                No Claude Code ou no Cowork, adicione o nosso marketplace:
                <Copiavel valor="/plugin marketplace add FilipeMolinariMoura/wpp-voice-mcp" />
              </li>
              <li>
                Instale o plugin com a versão completa, com voz:
                <Copiavel valor="/plugin install whatsapp-voice@prismax" />
              </li>
              <li>
                Na primeira vez, o Claude abre a nossa página: clique em <b>Autorizar</b>.
              </li>
            </ol>
          )}
          {aba === "chatgpt" && (
            <ol className="pn-instrucoes">
              <li>
                No navegador do computador, abra <b>chatgpt.com/plugins</b>.{" "}
                <a href="https://chatgpt.com/plugins" target="_blank" rel="noopener noreferrer">
                  Abrir no ChatGPT ↗
                </a>
              </li>
              <li>
                Clique em <b>+</b> › <b>Adicionar servidor MCP personalizado</b>. Nome: <b>WhatsApp</b>. Conexão:
                <Copiavel valor={MCP_URL} />
              </li>
              <li>
                Na autenticação, escolha <b>OAuth</b>, sem preencher nada. Crie, instale e clique em <b>Autorizar</b> na
                nossa página.
              </li>
              <li>A OpenAI libera conector personalizado nos planos Business, Enterprise e Edu.</li>
            </ol>
          )}
          {aba === "outros" && <LinkPessoal eu={eu} recarregar={recarregar} />}
        </>
      )}
    </section>
  );
}

function LinkPessoal({ eu, recarregar }) {
  const [mostrar, setMostrar] = useState(false);
  const [link, setLink] = useState(eu.conector.link);
  const [erro, setErro] = useState("");
  useEffect(() => setLink(eu.conector.link), [eu.conector.link]);

  async function novo() {
    if (
      !confirm(
        "Gerar um link novo? O link atual para de funcionar e os assistentes já ligados precisam ser conectados de novo.",
      )
    )
      return;
    try {
      const r = await api("/link/novo", { metodo: "POST", corpo: {} });
      setLink(r.link);
      setMostrar(true);
      await recarregar();
    } catch (e) {
      setErro(e.message);
    }
  }

  return (
    <div className="pn-instrucoes-solto">
      <p className="pn-texto">
        Para Cursor, VS Code, Windsurf e outros assistentes com MCP: use o seu link pessoal. <b>Ele é como uma senha</b>
        : não compartilhe.
      </p>
      {link ? (
        <Copiavel valor={link} oculto={!mostrar} onMostrar={() => setMostrar(true)} />
      ) : (
        <p className="pn-aviso">Gere um link para ver aqui.</p>
      )}
      <button type="button" className="pn-link" onClick={novo}>
        {link ? "Gerar um link novo (desliga o atual)" : "Gerar meu link"}
      </button>
      {erro && (
        <p className="pn-erro" role="alert">
          {erro}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------- voz */

const ROTEIRO =
  "Oi! Tudo bem? Aqui é eu, gravando um áudio para a minha voz ficar bem natural. Eu falo do jeito de sempre, sem pressa, como se estivesse mandando uma mensagem para um cliente. Bom dia, boa tarde, boa noite. Pode deixar que eu te respondo ainda hoje. Obrigado pela preferência, viu? Qualquer coisa, me chama aqui que eu resolvo. Um abraço e até mais!";

function CartaoVoz({ eu, recarregar }) {
  const ativo = eu.cliente.estado === "ativo";
  const [refazer, setRefazer] = useState(false);
  if (!eu.voz.disponivel) return null;
  return (
    <section id="voz" className={`pn-cartao${ativo ? "" : " pn-travado"}`}>
      <CabecalhoCartao numero={3} titulo="Sua voz" feito={eu.voz.clonada} />
      {!ativo ? (
        <p className="pn-texto">
          Conecte o WhatsApp primeiro. Depois você grava 1 minuto e os áudios saem com a sua voz.
        </p>
      ) : eu.voz.clonada && !refazer ? (
        <TesteDeVoz eu={eu} onRefazer={() => setRefazer(true)} />
      ) : (
        <Gravador
          onPronto={async () => {
            setRefazer(false);
            await recarregar();
          }}
          onCancelar={eu.voz.clonada ? () => setRefazer(false) : undefined}
        />
      )}
    </section>
  );
}

function Gravador({ onPronto, onCancelar }) {
  const [fase, setFase] = useState("inicio"); // inicio | gravando | revisar | enviando
  const [segundos, setSegundos] = useState(0);
  const [audio, setAudio] = useState(null); // { blob, url, tipo }
  const [consentimento, setConsentimento] = useState(false);
  const [erro, setErro] = useState("");
  const gravador = useRef(null);
  const nivel = useRef(null);
  const parar = useRef(() => {});

  useEffect(() => () => parar.current(), []);

  async function comecar() {
    setErro("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      const tipo =
        ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) =>
          window.MediaRecorder?.isTypeSupported?.(t),
        ) || "";
      const rec = new MediaRecorder(stream, tipo ? { mimeType: tipo } : undefined);
      const partes = [];
      rec.ondataavailable = (e) => e.data.size && partes.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(partes, { type: rec.mimeType || tipo || "audio/webm" });
        setAudio({ blob, url: URL.createObjectURL(blob), tipo: blob.type });
        setFase("revisar");
      };
      // medidor de volume
      const ctx = new AudioContext();
      const fonte = ctx.createMediaStreamSource(stream);
      const analisador = ctx.createAnalyser();
      analisador.fftSize = 512;
      fonte.connect(analisador);
      const dados = new Uint8Array(analisador.fftSize);
      let raf;
      const medir = () => {
        analisador.getByteTimeDomainData(dados);
        let pico = 0;
        for (const v of dados) pico = Math.max(pico, Math.abs(v - 128));
        nivel.current?.style.setProperty("--nivel", String(Math.min(1, pico / 64)));
        raf = requestAnimationFrame(medir);
      };
      medir();
      const inicio = Date.now();
      const relogio = setInterval(() => {
        const s = Math.floor((Date.now() - inicio) / 1000);
        setSegundos(s);
        if (s >= 150) rec.state === "recording" && rec.stop();
      }, 250);
      parar.current = () => {
        clearInterval(relogio);
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((t) => t.stop());
        ctx.close().catch(() => {});
        if (rec.state === "recording") rec.stop();
      };
      rec.start(1000);
      gravador.current = rec;
      setSegundos(0);
      setFase("gravando");
    } catch {
      setErro("Não consegui usar o microfone. Libere o acesso no navegador ou envie um arquivo de áudio.");
    }
  }

  function terminar() {
    parar.current();
  }

  function arquivo(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 12_000_000) return setErro("Arquivo grande demais (máx. 12 MB).");
    setAudio({ blob: f, url: URL.createObjectURL(f), tipo: f.type || "audio/mpeg" });
    setSegundos(0);
    setFase("revisar");
  }

  async function enviar() {
    if (!consentimento) return setErro("Confirme que a voz é sua e que autoriza a clonagem.");
    setFase("enviando");
    setErro("");
    try {
      const base64 = await paraBase64(audio.blob);
      await api("/voz", { metodo: "POST", corpo: { audio: base64, tipo: audio.tipo, consentimento: true } });
      await onPronto();
    } catch (e) {
      setErro(e.message);
      setFase("revisar");
    }
  }

  const curto = fase === "gravando" && segundos < 45;
  return (
    <div className="pn-gravador">
      {fase === "inicio" && (
        <>
          <p className="pn-texto">
            Grave cerca de <b>1 minuto</b> lendo o texto abaixo, num lugar silencioso. Os áudios que o assistente mandar
            vão sair com a sua voz.
          </p>
          <blockquote className="pn-roteiro">{ROTEIRO}</blockquote>
          <div className="pn-acoes">
            <BotaoMetal tamanho="md" onClick={comecar}>
              <Microfone /> Começar a gravar
            </BotaoMetal>
            <label className="pn-secundario pn-arquivo">
              Enviar um áudio
              <input type="file" accept="audio/*" onChange={arquivo} />
            </label>
            {onCancelar && (
              <button type="button" className="pn-link" onClick={onCancelar}>
                Cancelar
              </button>
            )}
          </div>
        </>
      )}
      {fase === "gravando" && (
        <>
          <blockquote className="pn-roteiro pn-roteiro-grande">{ROTEIRO}</blockquote>
          <div className="pn-gravando">
            <span className="pn-gravando-ponto" aria-hidden="true" />
            <span className="pn-tempo" aria-live="off">
              {formatarTempo(segundos)}
            </span>
            <span ref={nivel} className="pn-nivel" aria-hidden="true">
              {Array.from({ length: 14 }, (_, i) => (
                <i key={i} />
              ))}
            </span>
            <button type="button" className="pn-secundario" onClick={terminar} disabled={curto}>
              {curto ? `Mais ${45 - segundos}s…` : "Terminar"}
            </button>
          </div>
        </>
      )}
      {(fase === "revisar" || fase === "enviando") && audio && (
        <>
          <p className="pn-texto">Ouça antes de enviar. Se tiver barulho ou música ao fundo, grave de novo.</p>
          <audio className="pn-player" controls src={audio.url} />
          <label className="pn-consentimento">
            <input
              type="checkbox"
              checked={consentimento}
              onChange={(e) => (setConsentimento(e.target.checked), setErro(""))}
            />
            <span>Esta é a minha própria voz e eu autorizo a clonagem para os meus áudios no WhatsApp Voice MCP.</span>
          </label>
          <div className="pn-acoes">
            <BotaoMetal tamanho="md" onClick={enviar} desabilitado={fase === "enviando"}>
              {fase === "enviando" ? "Clonando a sua voz…" : "Clonar minha voz"}
            </BotaoMetal>
            <button
              type="button"
              className="pn-link"
              onClick={() => (setAudio(null), setFase("inicio"))}
              disabled={fase === "enviando"}
            >
              Gravar de novo
            </button>
          </div>
        </>
      )}
      {erro && (
        <p className="pn-erro" role="alert">
          {erro}
        </p>
      )}
    </div>
  );
}

function TesteDeVoz({ eu, onRefazer }) {
  const [texto, setTexto] = useState("Oi! Recebi sua mensagem, já te respondo com calma, tá?");
  const [tocando, setTocando] = useState(false);
  const [url, setUrl] = useState(null);
  const [erro, setErro] = useState("");

  async function ouvir(e) {
    e.preventDefault();
    setTocando(true);
    setErro("");
    try {
      const r = await api("/voz/teste", { metodo: "POST", corpo: { texto }, bruto: true });
      const blob = await r.blob();
      const u = URL.createObjectURL(blob);
      setUrl(u);
      await new Audio(u).play().catch(() => {});
    } catch (err) {
      setErro(err.message);
    } finally {
      setTocando(false);
    }
  }

  return (
    <div className="pn-teste-voz">
      <div className="pn-conectado">
        <span className="pn-conectado-icone pn-icone-voz" aria-hidden="true">
          <Microfone />
        </span>
        <div>
          <b>Sua voz está clonada</b>
          <p>
            {eu.voz.desde ? `Desde ${new Date(eu.voz.desde).toLocaleDateString("pt-BR")}. ` : ""}Os áudios do assistente
            saem com ela.
          </p>
        </div>
        <button type="button" className="pn-link pn-link-discreto" onClick={onRefazer}>
          Regravar
        </button>
      </div>
      <form className="pn-teste-form" onSubmit={ouvir}>
        <label className="pn-campo">
          <span>Teste: escreva uma frase e ouça</span>
          <input value={texto} maxLength={220} onChange={(e) => setTexto(e.target.value)} />
        </label>
        <button type="submit" className="pn-secundario" disabled={tocando || texto.trim().length < 3}>
          {tocando ? "Gerando…" : "▶ Ouvir"}
        </button>
      </form>
      {url && <audio className="pn-player" controls src={url} />}
      {erro && (
        <p className="pn-erro" role="alert">
          {erro}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ lateral */

function CartaoUso({ uso }) {
  if (!uso) return null;
  const mes = new Date(`${uso.mes}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long" });
  return (
    <section className="pn-cartao pn-cartao-pequeno">
      <h2>Uso de {mes}</h2>
      <ul className="pn-uso">
        {uso.itens
          .filter((i) => i.limite || i.uso)
          .map((i) => (
            <li key={i.metrica}>
              <div className="pn-uso-linha">
                <span>{rotuloUso(i)}</span>
                <b>
                  {i.uso.toLocaleString("pt-BR")}
                  {i.limite ? <small> / {i.limite.toLocaleString("pt-BR")}</small> : null}
                </b>
              </div>
              {i.limite ? <Barra valor={i.uso / i.limite} /> : null}
            </li>
          ))}
      </ul>
      <p className="pn-nota">Os limites renovam no dia 1º.</p>
    </section>
  );
}

const ROTULOS_USO = {
  tts_caracteres: "Áudio com a sua voz (caracteres)",
  atendente_respostas: "Respostas do atendente",
  imagens: "Imagens geradas",
  videos: "Vídeos gerados",
  envios: "Mensagens enviadas",
};
const rotuloUso = (i) => ROTULOS_USO[i.metrica] || i.rotulo;

function Barra({ valor }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.style.setProperty("--v", String(Math.max(0.02, Math.min(1, valor))));
  }, [valor]);
  return (
    <span className={`pn-barra${valor >= 0.9 ? " cheia" : ""}`} aria-hidden="true">
      <i ref={ref} />
    </span>
  );
}

function CartaoAgenda({ ics }) {
  const webcal = ics.replace(/^https:/, "webcal:");
  return (
    <section className="pn-cartao pn-cartao-pequeno">
      <h2>Sua agenda</h2>
      <p className="pn-texto">Os compromissos que o assistente marca aparecem no seu calendário.</p>
      <div className="pn-agenda-botoes">
        <a
          className="pn-secundario"
          href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Google Agenda
        </a>
        <a className="pn-secundario" href={webcal}>
          Apple / Outlook
        </a>
      </div>
    </section>
  );
}

function CartaoAssinatura({ eu, recarregar }) {
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState("");
  const [erro, setErro] = useState("");

  async function cancelar() {
    setEnviando(true);
    setErro("");
    try {
      await api("/assinatura/cancelar", { metodo: "POST", corpo: { confirmar: true } });
      setMsg("Assinatura cancelada. O conector desliga em instantes. Obrigado por ter usado!");
      setConfirmando(false);
      setTimeout(recarregar, 4000);
    } catch (e) {
      setErro(e.message);
    } finally {
      setEnviando(false);
    }
  }

  const cancelado = eu.cliente.estado === "desativado";
  return (
    <section className="pn-cartao pn-cartao-pequeno">
      <h2>Assinatura</h2>
      <div className="pn-plano">
        <span>
          {PLANO.nome}
          <small>{eu.cliente.email}</small>
        </span>
        <b>
          {PLANO.por}
          <small>{PLANO.periodo}</small>
        </b>
      </div>
      {msg ? (
        <p className="pn-sucesso">{msg}</p>
      ) : cancelado ? (
        <BotaoMetal href="/assinar" tamanho="sm" largo>
          Assinar de novo
        </BotaoMetal>
      ) : eu.assinatura.cancelavel ? (
        confirmando ? (
          <div className="pn-cancelar">
            <p>Tem certeza? O conector desliga e os áudios com a sua voz param. Você pode voltar quando quiser.</p>
            <div className="pn-acoes">
              <button type="button" className="pn-perigo" onClick={cancelar} disabled={enviando}>
                {enviando ? "Cancelando…" : "Sim, cancelar"}
              </button>
              <button type="button" className="pn-link" onClick={() => setConfirmando(false)}>
                Manter assinatura
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="pn-link pn-link-discreto" onClick={() => setConfirmando(true)}>
            Cancelar assinatura
          </button>
        )
      ) : null}
      {erro && (
        <p className="pn-erro" role="alert">
          {erro}
        </p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------ peças */

function CabecalhoCartao({ numero, titulo, feito, opcional }) {
  return (
    <div className="pn-cabecalho">
      <span className={`pn-passo-num${feito ? " feito" : ""}`} aria-hidden="true">
        {feito ? <Check /> : numero}
      </span>
      <h2>{titulo}</h2>
      {feito ? <span className="pn-tag ok">Feito</span> : opcional ? <span className="pn-tag">{opcional}</span> : null}
    </div>
  );
}

function Copiavel({ valor, oculto = false, onMostrar }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2200);
    } catch {
      setCopiado(false);
    }
  }
  return (
    <span className="pn-copiavel">
      <code>{oculto ? `${valor.slice(0, 32)}${"•".repeat(16)}` : valor}</code>
      {oculto && (
        <button type="button" onClick={onMostrar}>
          Mostrar
        </button>
      )}
      <button type="button" onClick={copiar} className={copiado ? "ok" : ""}>
        {copiado ? "Copiado ✓" : "Copiar"}
      </button>
    </span>
  );
}

function Esqueleto() {
  return (
    <div className="pn-esqueleto" aria-busy="true" aria-label="Carregando o painel">
      <span />
      <span />
      <span />
    </div>
  );
}

function paraBase64(blob) {
  return new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] || "");
    r.onerror = falha;
    r.readAsDataURL(blob);
  });
}

const formatarTempo = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function Check() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12.5 10 17.5 19 7" />
    </svg>
  );
}

function Microfone() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

function Whats() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7a2.8 2.8 0 0 0 1.8-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}
