// Peças de confiança: garantias, formas de pagamento, quem faz e dúvidas.
// Regra: só fatos verificáveis. Nada de número de cliente, depoimento ou selo inventado.
import { AUTOR, LIMITES, LINKS, PLANO, PRAZO_ATIVACAO_HORAS } from "../site.js";
import { BotaoMetal, Seta } from "./BotaoMetal.jsx";

const Icone = {
  escudo: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 4.6-3.4 8.3-8 9-4.6-.7-8-4.4-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>
  ),
  cadeado: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></svg>
  ),
  check: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5" /></svg>
  ),
  codigo: (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5" /></svg>
  ),
};

export const GARANTIAS = [
  { icone: "escudo", titulo: "7 dias de garantia", texto: "Não gostou? Devolvemos tudo, sem pergunta." },
  { icone: "cadeado", titulo: "Pagamento seguro", texto: "Pix, cartão ou boleto pelo Asaas." },
  { icone: "check", titulo: "Você aprova tudo", texto: "Nenhuma mensagem sai sem o seu ok." },
  { icone: "codigo", titulo: "Código aberto", texto: "Auditável no GitHub, licença MIT." },
];

export function FaixaGarantias() {
  return (
    <section className="cf-garantias" aria-label="Garantias">
      <ul>
        {GARANTIAS.map((g) => (
          <li key={g.titulo}>
            <span className="cf-icone">{Icone[g.icone]}</span>
            <span>
              <b>{g.titulo}</b>
              <small>{g.texto}</small>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Bandeiras aceitas. Elo e boleto não têm ícone de marca livre: viram etiqueta de texto.
export function Pagamentos({ claro = false }) {
  return (
    <div className={`cf-pagamentos${claro ? " cf-pagamentos-claro" : ""}`} aria-label="Formas de pagamento aceitas">
      <span className="cf-chip"><img src="/icons/pagamento/pix.svg" alt="" width="14" height="14" />Pix</span>
      <span className="cf-chip"><img src="/icons/pagamento/visa.svg" alt="Visa" width="30" height="14" /></span>
      <span className="cf-chip"><img src="/icons/pagamento/mastercard.svg" alt="Mastercard" width="22" height="14" /></span>
      <span className="cf-chip cf-chip-texto cf-elo">elo</span>
      <span className="cf-chip"><img src="/icons/pagamento/americanexpress.svg" alt="American Express" width="16" height="16" /></span>
      <span className="cf-chip cf-chip-texto">Boleto</span>
    </div>
  );
}

export const REDES = [
  { nome: "Instagram", url: AUTOR.instagram, icone: "/icons/instagram.svg", texto: "@femmolinari" },
  { nome: "LinkedIn", url: AUTOR.linkedin, icone: "/icons/linkedin.svg", texto: "Filipe Molinari" },
  { nome: "GitHub", url: AUTOR.github, icone: "/icons/github.svg", texto: "FilipeMolinariMoura" },
].filter((r) => r.url);

export function QuemFaz() {
  return (
    <section className="cf-quem" aria-labelledby="cf-quem-titulo">
      <div className="cf-quem-caixa">
        <img className="cf-quem-foto" src={AUTOR.foto} alt={`Foto de ${AUTOR.nome}`} width="112" height="112" loading="lazy" decoding="async" />
        <div className="cf-quem-texto">
          <span className="cf-etiqueta">Quem está por trás</span>
          <h2 id="cf-quem-titulo">Feito por uma pessoa de verdade, que responde você.</h2>
          <p>
            Eu sou o {AUTOR.nome}, desenvolvedor e criador do WhatsApp Voice MCP e do Prisma. O código do conector é aberto: qualquer pessoa pode ver
            exatamente o que ele faz com o seu WhatsApp. Ficou com dúvida antes de assinar? Me chama.
          </p>
          <div className="cf-redes">
            {REDES.map((r) => (
              <a key={r.nome} href={r.url} target="_blank" rel="noopener noreferrer">
                <img src={r.icone} alt="" width="18" height="18" />
                <span>
                  <b>{r.nome}</b>
                  <small>{r.texto}</small>
                </span>
              </a>
            ))}
            <a href={LINKS.sobre} className="cf-redes-mais">Quem sou eu →</a>
          </div>
        </div>
      </div>
    </section>
  );
}

const DUVIDAS = [
  {
    p: "Preciso saber programar?",
    r: [
      "Não. Você assina, lê um QR Code com o WhatsApp do celular e cola um link no seu assistente. A gente manda o passo a passo e cuida do servidor.",
    ],
  },
  {
    p: "Em quais assistentes funciona?",
    r: [
      "Em qualquer assistente que aceite conector personalizado (MCP remoto): Claude, ChatGPT, Gemini, Grok, Perplexity, Le Chat, Manus, Cursor, Copilot, Windsurf, LM Studio, n8n, Make e Zapier.",
      "No Claude funciona em todos os planos, até no gratuito, e no app do celular. No ChatGPT, o conector personalizado está hoje nos planos Business e Enterprise. Na dúvida, fale com a gente antes de assinar.",
    ],
  },
  {
    p: "Ele responde sozinho por mim?",
    r: [
      "Só se você quiser. Por padrão tudo vira rascunho e espera você aprovar. O atendente de IA pode responder sozinho no modo automático, dentro das regras e do horário que você definir.",
    ],
  },
  {
    p: "Meu número pode ser bloqueado?",
    r: [
      "Pode, e a gente prefere falar disso de frente. A conexão é como um aparelho a mais, por uma API não oficial, e toda conexão não oficial tem algum risco.",
      "O risco cresce com volume alto, mensagens iguais em sequência e mensagens para quem não tem o seu contato. Por isso o plano já vem com limite de 30 envios por hora e 200 por dia, intervalo entre envios e “digitando…” antes de cada mensagem.",
    ],
  },
  {
    p: "Funciona com WhatsApp Business?",
    r: ["Sim. Funciona com o WhatsApp e com o WhatsApp Business, conectando como um aparelho a mais, do mesmo jeito que o WhatsApp Web."],
  },
  {
    p: "Em quanto tempo fica pronto?",
    r: [
      `Em até ${PRAZO_ATIVACAO_HORAS} horas depois do pagamento confirmado, normalmente bem antes. Você recebe o QR Code para conectar o seu número e, em seguida, o link do seu conector com o passo a passo.`,
    ],
  },
  {
    p: "Quais são os limites do plano?",
    r: [LIMITES.map((l) => `${l.rotulo}: ${l.valor}`).join(" · ") + ". Precisa de mais? Fale com a gente."],
  },
  {
    p: "E os meus dados? E a LGPD?",
    r: [
      "A sessão do WhatsApp e as mensagens que o assistente precisa ler ficam no nosso servidor, só para o serviço funcionar. Não vendemos e não usamos as suas conversas para outra coisa. Quando você cancela, apagamos.",
    ],
    link: { texto: "Ler a política de privacidade", url: LINKS.privacidade },
  },
  {
    p: "Posso cancelar quando quiser?",
    r: [
      "Pode, sem multa e sem fidelidade. E nos primeiros 7 dias você pode desistir e receber o valor de volta, inteiro (Código de Defesa do Consumidor, art. 49).",
    ],
  },
  {
    p: "Como funciona o pagamento?",
    r: ["Mensal, pelo Asaas, instituição de pagamento autorizada pelo Banco Central. Pix e cartão confirmam na hora; boleto em até 3 dias úteis."],
  },
];

export function Duvidas() {
  return (
    <section className="cf-duvidas" id="duvidas" aria-labelledby="cf-duvidas-titulo">
      <div className="cf-duvidas-caixa">
        <div className="cf-duvidas-topo">
          <span className="cf-etiqueta">Dúvidas</span>
          <h2 id="cf-duvidas-titulo">Antes de assinar, a gente responde.</h2>
          <p>Não achou a sua? Mande uma mensagem no <a href={AUTOR.instagram} target="_blank" rel="noopener noreferrer">Instagram</a>.</p>
        </div>
        <div className="cf-faq">
          {DUVIDAS.map((d) => (
            <details key={d.p}>
              <summary>{d.p}</summary>
              <div>
                {d.r.map((t) => (
                  <p key={t.slice(0, 24)}>{t}</p>
                ))}
                {d.link && (
                  <p>
                    <a href={d.link.url}>{d.link.texto}</a>
                  </p>
                )}
              </div>
            </details>
          ))}
        </div>
        <div className="cf-duvidas-acao">
          <BotaoMetal href={LINKS.assinar} tamanho="lg">
            Assinar por {PLANO.por}
            {PLANO.periodo} <Seta />
          </BotaoMetal>
          <span>7 dias de garantia · cancela quando quiser</span>
        </div>
      </div>
    </section>
  );
}
