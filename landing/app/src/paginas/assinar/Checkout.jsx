// Checkout próprio: dados, forma de pagamento (Pix, cartão ou boleto) e o resultado, tudo na nossa tela.
// O servidor (/api/assinar) valida de novo e fala com o Asaas; os dados do cartão não são guardados.
import { useEffect, useRef, useState } from "react";
import { AUTOR, LIMITES, LINKS, MARCA, PLANO } from "../../site.js";
import { BotaoMetal } from "../../vendas/BotaoMetal.jsx";
import { Pagamentos } from "../../vendas/Confianca.jsx";
import {
  bandeiraDoCartao,
  mascararCartao,
  mascararCep,
  mascararDocumento,
  mascararTelefone,
  mascararValidade,
  soDigitos,
  validarAssinatura,
} from "../../../../js/validacao.js";

// Nome que o banco mostra no Pix. Tem que bater com o cadastro do Asaas, senão a pessoa desiste na hora de pagar.
const RECEBEDOR = "Filipe Molinari Moura";

const FORMAS = [
  { id: "PIX", rotulo: "Pix", nota: "aprovação na hora" },
  { id: "CREDIT_CARD", rotulo: "Cartão", nota: "renova sozinho" },
  { id: "BOLETO", rotulo: "Boleto", nota: "até 3 dias úteis" },
];

const BANDEIRAS = { visa: "VISA", mastercard: "Mastercard", elo: "elo", amex: "AMEX", hipercard: "Hipercard", diners: "Diners" };

const VAZIO = {
  nome: "",
  email: "",
  telefone: "",
  cpfCnpj: "",
  aceite: false,
  site: "",
  cartao: { numero: "", titular: "", validade: "", cvv: "", cep: "", numeroEndereco: "" },
};

export default function Checkout() {
  const [f, setF] = useState(VAZIO);
  const [forma, setForma] = useState("PIX");
  const [erros, setErros] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [erroGeral, setErroGeral] = useState("");
  const [resultado, setResultado] = useState(null);
  const [verso, setVerso] = useState(false);
  const topo = useRef(null);

  const campo = (k) => (e) => {
    let v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    if (k === "telefone") v = mascararTelefone(v);
    if (k === "cpfCnpj") v = mascararDocumento(v);
    setF((x) => ({ ...x, [k]: v }));
    setErros((x) => ({ ...x, [k]: undefined }));
  };
  const campoCartao = (k) => (e) => {
    let v = e.target.value;
    if (k === "numero") v = mascararCartao(v);
    if (k === "validade") v = mascararValidade(v);
    if (k === "cvv") v = soDigitos(v).slice(0, 4);
    if (k === "cep") v = mascararCep(v);
    if (k === "titular") v = v.toUpperCase();
    setF((x) => ({ ...x, cartao: { ...x.cartao, [k]: v } }));
    setErros((x) => ({ ...x, [k]: undefined }));
  };

  async function enviar(e) {
    e.preventDefault();
    if (enviando) return;
    setErroGeral("");
    const corpo = { ...f, forma, cartao: forma === "CREDIT_CARD" ? f.cartao : undefined };
    const v = validarAssinatura(corpo);
    if (!v.ok) {
      setErros(v.erros || {});
      const primeiro = document.querySelector(`[name="${Object.keys(v.erros || {})[0]}"]`);
      primeiro?.focus();
      return;
    }
    setEnviando(true);
    try {
      const r = await fetch("/api/assinar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) {
        if (j.erros) setErros(j.erros);
        setErroGeral(j.erro || (j.erros ? "Confira os campos marcados." : "Não deu certo agora. Tente de novo em instantes."));
        return;
      }
      setResultado(j);
      topo.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch {
      setErroGeral("Sem conexão com o servidor. Confira a internet e tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="ck" ref={topo}>
      <header className="ck-topo">
        <a href="/" className="ck-marca" aria-label={`${MARCA.nome}, voltar ao início`}>
          <img src={MARCA.wordmark} alt={MARCA.nome} width="190" height="28" />
        </a>
        <span className="ck-seguro">
          <Cadeado /> Conexão protegida
        </span>
      </header>

      <main className="ck-grade">
        <section className="ck-principal" aria-live="polite">
          {resultado ? (
            <Resultado r={resultado} email={f.email} onVoltar={() => setResultado(null)} />
          ) : (
            <form className="ck-form" onSubmit={enviar} noValidate>
              <h1>Assinar o {MARCA.nome}</h1>
              <p className="ck-intro">Assim que o pagamento é confirmado, o acesso chega no seu e-mail.</p>

              <fieldset>
                <legend>
                  <span>1</span> Seus dados
                </legend>
                <div className="ck-campos">
                  <Campo rotulo="Nome completo" nome="nome" erro={erros.nome} largo>
                    <input name="nome" autoComplete="name" value={f.nome} onChange={campo("nome")} placeholder="Como está no documento" />
                  </Campo>
                  <Campo rotulo="E-mail" nome="email" erro={erros.email} ajuda="É com ele que você entra no painel.">
                    <input name="email" type="email" autoComplete="email" inputMode="email" value={f.email} onChange={campo("email")} placeholder="voce@email.com" />
                  </Campo>
                  <Campo rotulo="WhatsApp" nome="telefone" erro={erros.telefone}>
                    <input name="telefone" type="tel" autoComplete="tel-national" inputMode="tel" value={f.telefone} onChange={campo("telefone")} placeholder="(11) 91234-5678" />
                  </Campo>
                  <Campo rotulo="CPF ou CNPJ" nome="cpfCnpj" erro={erros.cpfCnpj} largo ajuda="O Asaas exige para emitir a cobrança no seu nome. Não usamos para mais nada.">
                    <input name="cpfCnpj" inputMode="numeric" value={f.cpfCnpj} onChange={campo("cpfCnpj")} placeholder="000.000.000-00" />
                  </Campo>
                </div>
                <input className="ck-armadilha" name="site" tabIndex={-1} autoComplete="off" value={f.site} onChange={campo("site")} aria-hidden="true" />
              </fieldset>

              <fieldset>
                <legend>
                  <span>2</span> Pagamento
                </legend>
                <div className="ck-formas" role="tablist" aria-label="Forma de pagamento">
                  {FORMAS.map((x) => (
                    <button
                      key={x.id}
                      type="button"
                      role="tab"
                      aria-selected={forma === x.id}
                      className={forma === x.id ? "ativa" : ""}
                      onClick={() => {
                        setForma(x.id);
                        setErroGeral("");
                      }}
                    >
                      <IconeForma id={x.id} />
                      <b>{x.rotulo}</b>
                      <small>{x.nota}</small>
                    </button>
                  ))}
                </div>

                {forma === "PIX" && (
                  <p className="ck-explica">
                    O QR Code aparece nesta tela, que confirma sozinha quando o pagamento cai. Nada é debitado sozinho: nos próximos meses você recebe um novo
                    Pix por e-mail e decide se paga.
                  </p>
                )}
                {forma === "BOLETO" && (
                  <p className="ck-explica">O boleto aparece aqui e também vai para o seu e-mail. A ativação acontece quando o banco compensar, em até 3 dias úteis.</p>
                )}
                {forma === "CREDIT_CARD" && (
                  <div className="ck-cartao">
                    <CartaoVisual c={f.cartao} verso={verso} />
                    <div className="ck-campos">
                      <Campo rotulo="Número do cartão" nome="numero" erro={erros.numero} largo>
                        <input name="numero" inputMode="numeric" autoComplete="cc-number" value={f.cartao.numero} onChange={campoCartao("numero")} placeholder="0000 0000 0000 0000" />
                      </Campo>
                      <Campo rotulo="Nome impresso no cartão" nome="titular" erro={erros.titular} largo>
                        <input name="titular" autoComplete="cc-name" value={f.cartao.titular} onChange={campoCartao("titular")} placeholder="NOME COMO NO CARTÃO" />
                      </Campo>
                      <Campo rotulo="Validade" nome="validade" erro={erros.validade}>
                        <input name="validade" inputMode="numeric" autoComplete="cc-exp" value={f.cartao.validade} onChange={campoCartao("validade")} placeholder="MM/AA" />
                      </Campo>
                      <Campo rotulo="CVV" nome="cvv" erro={erros.cvv}>
                        <input
                          name="cvv"
                          inputMode="numeric"
                          autoComplete="cc-csc"
                          value={f.cartao.cvv}
                          onChange={campoCartao("cvv")}
                          onFocus={() => setVerso(true)}
                          onBlur={() => setVerso(false)}
                          placeholder="123"
                        />
                      </Campo>
                      <Campo rotulo="CEP da fatura do cartão" nome="cep" erro={erros.cep}>
                        <input name="cep" inputMode="numeric" autoComplete="postal-code" value={f.cartao.cep} onChange={campoCartao("cep")} placeholder="00000-000" />
                      </Campo>
                      <Campo rotulo="Número do endereço" nome="numeroEndereco" erro={erros.numeroEndereco}>
                        <input name="numeroEndereco" value={f.cartao.numeroEndereco} onChange={campoCartao("numeroEndereco")} placeholder="123 ou S/N" />
                      </Campo>
                    </div>
                    <p className="ck-explica">Cobramos {PLANO.por} agora e o cartão renova sozinho todo mês. Cancela quando quiser, sem multa.</p>
                  </div>
                )}
              </fieldset>

              <label className={`ck-aceite${erros.aceite ? " com-erro" : ""}`}>
                <input type="checkbox" name="aceite" checked={f.aceite} onChange={campo("aceite")} />
                <span>
                  Li e aceito os{" "}
                  <a href={LINKS.termos} target="_blank" rel="noopener">
                    termos de uso
                  </a>{" "}
                  e a{" "}
                  <a href={LINKS.privacidade} target="_blank" rel="noopener">
                    política de privacidade
                  </a>
                  .
                </span>
              </label>
              {erros.aceite && <p className="ck-erro">{erros.aceite}</p>}

              {erroGeral && (
                <p className="ck-alerta" role="alert">
                  {erroGeral}
                </p>
              )}

              <BotaoMetal tipo="submit" tamanho="lg" largo desabilitado={enviando}>
                {enviando ? (
                  <>
                    <span className="ck-giro" aria-hidden="true" /> Processando…
                  </>
                ) : forma === "PIX" ? (
                  `Gerar Pix de ${PLANO.por}`
                ) : forma === "BOLETO" ? (
                  `Gerar boleto de ${PLANO.por}`
                ) : (
                  `Assinar por ${PLANO.por}${PLANO.periodo}`
                )}
              </BotaoMetal>
              <p className="ck-selo-garantia">
                <Escudo />
                <span>
                  <b>Garantia de 7 dias.</b> Não gostou, devolvemos o valor inteiro, sem pergunta.
                </span>
              </p>
              <p className="ck-rodape-form">
                <Cadeado />
                <span>
                  Quem processa é o <a href="https://www.asaas.com" target="_blank" rel="noopener noreferrer">Asaas</a>, instituição de pagamento autorizada
                  pelo Banco Central. Não guardamos os dados do seu cartão.
                </span>
              </p>
              <Pagamentos />
            </form>
          )}
        </section>

        <Resumo />
      </main>

      <footer className="ck-pe">
        <span>© 2026 Filipe Molinari · {MARCA.nome}</span>
        <a href={LINKS.termos}>Termos</a>
        <a href={LINKS.privacidade}>Privacidade</a>
        <a href="/">Voltar ao site</a>
      </footer>
    </div>
  );
}

function Campo({ rotulo, nome, erro, largo, ajuda, children }) {
  return (
    <label className={`ck-campo${largo ? " largo" : ""}${erro ? " com-erro" : ""}`}>
      <span>{rotulo}</span>
      {children}
      {ajuda && !erro && <small className="ck-ajuda">{ajuda}</small>}
      {erro && (
        <small className="ck-erro" id={`erro-${nome}`}>
          {erro}
        </small>
      )}
    </label>
  );
}

function Escudo() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="ck-escudo">
      <path d="M12 3l8 3v6c0 4.6-3.4 8.3-8 9-4.6-.7-8-4.4-8-9V6z" />
      <path d="M8.5 12l2.5 2.5 4.5-5" />
    </svg>
  );
}

// Um mês depois de hoje, no mesmo dia (ou no último dia, se o mês for mais curto).
function proximaCobranca() {
  const h = new Date();
  const ultimo = new Date(h.getFullYear(), h.getMonth() + 2, 0).getDate();
  return new Date(h.getFullYear(), h.getMonth() + 1, Math.min(h.getDate(), ultimo)).toLocaleDateString("pt-BR", { day: "numeric", month: "long" });
}

function Resumo() {
  return (
    <>
      <aside className="ck-resumo" aria-label="Resumo do pedido">
        <p className="ck-resumo-plano">
          <img src={MARCA.logo} alt="" width="40" height="40" />
          <span>
            Plano {PLANO.nome}
            <small>Assinatura mensal</small>
          </span>
        </p>
        <dl>
          <div className="hoje">
            <dt>Você paga hoje</dt>
            <dd>{PLANO.por}</dd>
          </div>
          <div>
            <dt>Próxima cobrança, {proximaCobranca()}</dt>
            <dd>{PLANO.por}</dd>
          </div>
        </dl>
        <ul>
          <li>Sem taxa de adesão e sem fidelidade</li>
          <li>Cancela sozinho, no seu painel</li>
          {LIMITES.slice(0, 4).map((l) => (
            <li key={l.rotulo} className="limite">
              {l.rotulo}: <b>{l.valor}</b>
            </li>
          ))}
        </ul>
      </aside>

      <section className="ck-confianca" aria-label="Quem vende e o que acontece depois">
        <div className="ck-autor">
          <img src={AUTOR.foto} alt={`Foto de ${AUTOR.nome}`} width="60" height="60" />
          <div>
            <h2>Quem recebe o pagamento</h2>
            <p>
              <b>{RECEBEDOR}</b>, criador do {MARCA.nome}, em Niterói (RJ). É esse o nome que aparece no seu banco ao pagar o Pix.
            </p>
            <p>
              Dúvida antes de pagar? <a href={AUTOR.instagram} target="_blank" rel="noopener noreferrer">Fale comigo no Instagram</a> ou{" "}
              <a href={LINKS.sobre}>veja quem eu sou</a>.
            </p>
          </div>
        </div>
        <div className="ck-depois">
          <h2>Depois de pagar</h2>
          <ol>
            <li>Chega um e-mail com o acesso ao seu painel.</li>
            <li>Você lê um QR Code com o celular e o WhatsApp conecta.</li>
            <li>Você autoriza no Claude ou no ChatGPT e já pode pedir.</li>
          </ol>
        </div>
      </section>
    </>
  );
}

function Resultado({ r, email, onVoltar }) {
  const [pago, setPago] = useState(r.tipo === "pago");
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (pago || !r.pagamentoId || !r.recibo || !["pix", "boleto", "analise"].includes(r.tipo)) return;
    let vivo = true;
    let tentativas = 0;
    const intervalo = r.tipo === "pix" ? 4000 : 15000;
    const perguntar = async () => {
      if (!vivo || document.hidden) return;
      tentativas++;
      try {
        const s = await (await fetch(`/api/pagamento?id=${encodeURIComponent(r.pagamentoId)}&r=${encodeURIComponent(r.recibo)}`)).json();
        if (vivo && s.pago) setPago(true);
      } catch {
        // tenta de novo no próximo ciclo
      }
    };
    const id = setInterval(() => (tentativas < 450 ? perguntar() : clearInterval(id)), intervalo);
    return () => {
      vivo = false;
      clearInterval(id);
    };
  }, [r, pago]);

  async function copiar(texto) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }

  if (pago) {
    // O painel já abre com o e-mail preenchido (fica só nesta aba, fora da URL).
    try {
      if (email) sessionStorage.setItem("wvm_email", email);
    } catch {
      // navegação privada sem armazenamento: o cliente digita o e-mail
    }
    return (
      <div className="ck-resultado ck-sucesso">
        <div className="ck-selo" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5 10 17.5 19 7" />
          </svg>
        </div>
        <h1>Pagamento confirmado. Bem-vindo!</h1>
        <p>
          Sua assinatura do plano {PLANO.nome} está ativa. Mandamos para <b>{email}</b> o acesso ao seu painel, onde você termina tudo
          sozinho, agora mesmo:
        </p>
        <ol className="ck-passos">
          <li>Leia o QR Code com o WhatsApp do celular, em Dispositivos conectados.</li>
          <li>Adicione o conector no Claude ou no ChatGPT e autorize com o seu e-mail.</li>
          <li>Peça: "resume minhas conversas de hoje".</li>
        </ol>
        <div className="ck-acoes">
          <BotaoMetal href="/painel" tamanho="md">
            Abrir meu painel
          </BotaoMetal>
          <a className="ck-link" href={LINKS.conectar}>
            Como conectar no Claude e no ChatGPT
          </a>
        </div>
      </div>
    );
  }

  if (r.tipo === "pix") {
    return (
      <div className="ck-resultado">
        <p className="ck-etapa">Pix gerado</p>
        <h1>Pague com o app do seu banco.</h1>
        <p>
          Leia o QR Code ou use o copia e cola. O recebedor aparece como <b>{RECEBEDOR}</b>. Pagou, esta tela confirma sozinha.
        </p>
        <div className="ck-pix">
          {r.qrCode && <img src={`data:image/png;base64,${r.qrCode}`} alt="QR Code do Pix" width="240" height="240" />}
          <div className="ck-pix-lado">
            <p className="ck-valor">
              {formatarValor(r.valor)} <small>primeira mensalidade</small>
            </p>
            {r.copiaCola && (
              <>
                <label className="ck-campo largo">
                  <span>Pix copia e cola</span>
                  <input readOnly value={r.copiaCola} onFocus={(e) => e.target.select()} />
                </label>
                <BotaoMetal tamanho="md" largo onClick={() => copiar(r.copiaCola)}>
                  {copiado ? "Código copiado!" : "Copiar código Pix"}
                </BotaoMetal>
              </>
            )}
            <p className="ck-aguardando">
              <span className="ck-pulso" aria-hidden="true" /> Aguardando o pagamento…
            </p>
          </div>
        </div>
        <button type="button" className="ck-link" onClick={onVoltar}>
          Prefiro pagar de outro jeito
        </button>
      </div>
    );
  }

  if (r.tipo === "boleto") {
    return (
      <div className="ck-resultado">
        <p className="ck-etapa">Boleto gerado</p>
        <h1>Seu boleto está pronto.</h1>
        <p>Também mandamos para o seu e-mail. A assinatura ativa quando o banco compensar, em até 3 dias úteis.</p>
        {r.linha && (
          <label className="ck-campo largo">
            <span>Linha digitável</span>
            <input readOnly value={r.linha} onFocus={(e) => e.target.select()} />
          </label>
        )}
        <div className="ck-acoes">
          {r.boletoUrl && (
            <BotaoMetal href={r.boletoUrl} tamanho="md" target="_blank" rel="noopener">
              Abrir boleto
            </BotaoMetal>
          )}
          {r.linha && (
            <button type="button" className="ck-link" onClick={() => copiar(r.linha)}>
              {copiado ? "Linha copiada!" : "Copiar linha digitável"}
            </button>
          )}
        </div>
        <button type="button" className="ck-link" onClick={onVoltar}>
          Prefiro Pix ou cartão (aprovação na hora)
        </button>
      </div>
    );
  }

  if (r.tipo === "ja-assinante") {
    return (
      <div className="ck-resultado">
        <h1>Você já é assinante.</h1>
        <p>{r.mensagem}</p>
        <div className="ck-acoes">
          <BotaoMetal href={LINKS.conectar} tamanho="md">
            Ver como conectar
          </BotaoMetal>
        </div>
      </div>
    );
  }

  if (r.tipo === "email") {
    return (
      <div className="ck-resultado">
        <h1>Sua fatura vai chegar por e-mail.</h1>
        <p>
          O banco demorou para gerar o código aqui na tela. O Asaas manda a fatura para <b>{email}</b>. Nada foi cobrado ainda.
        </p>
        <button type="button" className="ck-link" onClick={onVoltar}>
          Tentar de novo agora
        </button>
      </div>
    );
  }

  return (
    <div className="ck-resultado">
      <p className="ck-etapa">Quase lá</p>
      <h1>Pagamento em análise.</h1>
      <p>
        O pagamento está sendo conferido pela operadora, o que costuma levar poucos minutos. Avisamos em <b>{email}</b> assim que for aprovado.
      </p>
      <p className="ck-aguardando">
        <span className="ck-pulso" aria-hidden="true" /> Acompanhando por aqui…
      </p>
    </div>
  );
}

function CartaoVisual({ c, verso }) {
  const digitos = soDigitos(c.numero);
  const bandeira = bandeiraDoCartao(digitos);
  const mostrado = (digitos + "•".repeat(Math.max(0, 16 - digitos.length))).slice(0, Math.max(16, digitos.length)).replace(/(.{4})(?=.)/g, "$1 ");
  return (
    <div className={`ck-cartao-visual${verso ? " virado" : ""}`} aria-hidden="true">
      <div className="ck-cv-frente">
        <div className="ck-cv-topo">
          <span className="ck-cv-chip" />
          <span className="ck-cv-bandeira">{bandeira ? BANDEIRAS[bandeira] : ""}</span>
        </div>
        <p className="ck-cv-numero">{mostrado}</p>
        <div className="ck-cv-base">
          <span>{c.titular || "NOME NO CARTÃO"}</span>
          <span>{c.validade || "MM/AA"}</span>
        </div>
      </div>
      <div className="ck-cv-verso">
        <span className="ck-cv-tarja" />
        <span className="ck-cv-cvv">{c.cvv || "•••"}</span>
      </div>
    </div>
  );
}

function IconeForma({ id }) {
  if (id === "PIX")
    return (
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
        <path d="m12 2.8 4.1 4.1-4.1 4.1-4.1-4.1zM12 13l4.1 4.1-4.1 4.1-4.1-4.1zM6.9 7.9 11 12l-4.1 4.1L2.8 12zM17.1 7.9l4.1 4.1-4.1 4.1L13 12z" />
      </svg>
    );
  if (id === "CREDIT_CARD")
    return (
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
        <path d="M2.5 9.5h19M6 15h4" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M4 5v14M7 5v14M10 5v14M13 5v14M15.5 5v14M18 5v14M20 5v14" />
    </svg>
  );
}

function Cadeado() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

function formatarValor(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : PLANO.por;
}
