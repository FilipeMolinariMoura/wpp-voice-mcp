import type { Config } from "../config.js";
import { request } from "../http-client.js";
import { log } from "../logger.js";

/** E-mails do plano Tudo pronto, enviados pela Resend. Sem RESEND_API_KEY, só registra no log. */
export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export class Mailer {
  constructor(
    private readonly config: Pick<Config, "RESEND_API_KEY" | "EMAIL_FROM" | "EMAIL_REPLY_TO" | "DRY_RUN">,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  get enabled(): boolean {
    return Boolean(this.config.RESEND_API_KEY);
  }

  async send(e: Email): Promise<boolean> {
    if (!this.enabled || this.config.DRY_RUN) {
      log.info("e-mail não enviado (sem Resend ou simulação)", { assunto: e.subject });
      return false;
    }
    try {
      await request("Resend", "https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${this.config.RESEND_API_KEY}` },
        json: {
          from: this.config.EMAIL_FROM,
          to: [e.to],
          subject: e.subject,
          html: e.html,
          text: e.text,
          ...(this.config.EMAIL_REPLY_TO ? { reply_to: this.config.EMAIL_REPLY_TO } : {}),
        },
        timeoutMs: 15_000,
        retries: 2,
      });
      return true;
    } catch (err) {
      log.warn("e-mail falhou", { assunto: e.subject, erro: (err as Error).message });
      return false;
    }
  }
}

/* ---------------- modelos ---------------- */

const first = (nome?: string) => (nome ?? "").trim().split(/\s+/)[0] || "";
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const ola = (nome?: string) => (first(nome) ? `Oi, ${esc(first(nome))}!` : "Oi!");

function layout(o: {
  previa: string;
  titulo: string;
  corpo: string;
  botao?: { texto: string; url: string };
  rodape?: string;
}) {
  const botao = o.botao
    ? `<tr><td style="padding:8px 0 4px"><a href="${esc(o.botao.url)}" style="display:inline-block;background:#6d3df0;background-image:linear-gradient(135deg,#945cec,#6524ce);color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 26px;border-radius:999px">${esc(o.botao.texto)}</a></td></tr>`
    : "";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(o.titulo)}</title></head>
<body style="margin:0;padding:0;background:#f4f2f8">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(o.previa)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2f8;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #ebe8f2;border-radius:20px;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;color:#24212e">
<tr><td style="padding:28px 32px 0"><img src="https://wpp.prismax.tech/brand/logo-wordmark-light.png" width="180" alt="WhatsApp Voice MCP" style="display:block;height:auto;border:0"></td></tr>
<tr><td style="padding:22px 32px 30px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
<tr><td style="font-size:22px;line-height:1.25;font-weight:700;color:#17141f;padding-bottom:12px">${esc(o.titulo)}</td></tr>
<tr><td style="font-size:15px;line-height:1.6;color:#3d3a48;padding-bottom:14px">${o.corpo}</td></tr>
${botao}
</table></td></tr>
<tr><td style="padding:18px 32px 26px;border-top:1px solid #f0edf5;font-size:12px;line-height:1.5;color:#7a7588">${o.rodape ?? "Você recebeu este e-mail porque assina o WhatsApp Voice MCP. Dúvidas? Responda esta mensagem."}<br>WhatsApp Voice MCP · wpp.prismax.tech</td></tr>
</table></td></tr></table></body></html>`;
}

export function emailCodigo(p: { nome?: string; codigo: string; link: string }) {
  const corpo = `${ola(p.nome)} Use este código para entrar no seu painel:<br><br>
<span style="display:inline-block;font-size:30px;letter-spacing:8px;font-weight:700;color:#17141f;background:#f3efff;border-radius:14px;padding:12px 18px">${esc(p.codigo)}</span><br><br>
Ou toque no botão abaixo neste mesmo aparelho. O código e o botão valem por 15 minutos.`;
  return {
    subject: `${p.codigo} é o seu código de acesso`,
    html: layout({
      previa: `Seu código: ${p.codigo}`,
      titulo: "Seu código de acesso",
      corpo,
      botao: { texto: "Entrar no painel", url: p.link },
      rodape: "Não pediu este código? Pode ignorar: ninguém entra sem ele.",
    }),
    text: `${first(p.nome) ? `Oi, ${first(p.nome)}! ` : ""}Seu código de acesso ao painel: ${p.codigo}\n\nOu abra: ${p.link}\n\nVale por 15 minutos. Não pediu? Ignore este e-mail.`,
  };
}

export function emailBoasVindas(p: { nome?: string; link: string }) {
  const corpo = `${ola(p.nome)} Seu pagamento foi confirmado e o seu WhatsApp Voice MCP já está liberado.<br><br>
Falta só um passo, e leva um minuto: abrir o painel e <b>ler o QR Code com o WhatsApp do celular</b>. Depois disso o painel mostra como ligar no Claude ou no ChatGPT, com um clique.`;
  return {
    subject: "Pagamento confirmado: conecte o seu WhatsApp",
    html: layout({
      previa: "Falta só ler o QR Code no painel.",
      titulo: "Bem-vindo! Vamos conectar o seu WhatsApp",
      corpo,
      botao: { texto: "Abrir meu painel", url: p.link },
    }),
    text: `${first(p.nome) ? `Oi, ${first(p.nome)}! ` : ""}Seu pagamento foi confirmado. Abra o painel e leia o QR Code com o WhatsApp do celular: ${p.link}`,
  };
}

export function emailPronto(p: { nome?: string; painel: string }) {
  const corpo = `${ola(p.nome)} Seu WhatsApp está conectado. ✅<br><br>
Agora é só ligar no seu assistente:<br>
<b>Claude:</b> Configurações › Conectores › Adicionar conector personalizado › endereço <b>https://mcp.prismax.tech/mcp</b> › Conectar.<br>
<b>ChatGPT:</b> o painel mostra o seu link pessoal.<br><br>
Depois peça, por texto ou voz: “resume minhas conversas de hoje”. Nada sai sem você aprovar.`;
  return {
    subject: "Seu WhatsApp está conectado",
    html: layout({
      previa: "Agora é só ligar no Claude ou no ChatGPT.",
      titulo: "Tudo pronto!",
      corpo,
      botao: { texto: "Ligar no meu assistente", url: p.painel },
    }),
    text: `Seu WhatsApp está conectado. No Claude: Configurações > Conectores > Adicionar conector personalizado > https://mcp.prismax.tech/mcp. Painel: ${p.painel}`,
  };
}

export function emailAtraso(p: { nome?: string; fatura?: string; painel: string }) {
  const corpo = `${ola(p.nome)} A mensalidade ficou em aberto, então o seu conector foi pausado por enquanto. Assim que o pagamento cair, tudo volta sozinho, do jeito que estava.`;
  return {
    subject: "Sua mensalidade está em aberto",
    html: layout({
      previa: "O conector volta sozinho quando o pagamento cair.",
      titulo: "Conector pausado",
      corpo,
      botao: p.fatura ? { texto: "Pagar a fatura", url: p.fatura } : { texto: "Abrir meu painel", url: p.painel },
    }),
    text: `A mensalidade ficou em aberto e o conector foi pausado.${p.fatura ? ` Pague em: ${p.fatura}` : ""}`,
  };
}

export function emailCancelado(p: { nome?: string; assinar: string }) {
  const corpo = `${ola(p.nome)} Sua assinatura foi cancelada e o conector foi desligado. Obrigado por ter usado! Se quiser voltar, é só assinar de novo.`;
  return {
    subject: "Assinatura cancelada",
    html: layout({
      previa: "Seu conector foi desligado.",
      titulo: "Assinatura cancelada",
      corpo,
      botao: { texto: "Assinar de novo", url: p.assinar },
    }),
    text: `Sua assinatura foi cancelada e o conector foi desligado. Para voltar: ${p.assinar}`,
  };
}

export function emailOperador(p: { titulo: string; linhas: string[] }) {
  const corpo = p.linhas.map((l) => esc(l).replace(/\n/g, "<br>")).join("<br>");
  return {
    subject: `[WVM] ${p.titulo}`,
    html: layout({ previa: p.titulo, titulo: p.titulo, corpo, rodape: "Aviso automático de operação." }),
    text: [p.titulo, ...p.linhas].join("\n"),
  };
}
