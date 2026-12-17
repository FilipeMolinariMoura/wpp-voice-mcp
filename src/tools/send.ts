import { assertVoiceAllowed } from "./voice.js";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AppContext } from "../context.js";
import { defineTool, READ_LOCAL, SENDS, WRITE_LOCAL } from "./helpers.js";
import { describeDraft, describeReport, finishDraft, guardRecipient, resolveOne } from "./common.js";
import { describeRecipient, type Recipient } from "../domain/recipients.js";
import { fillTemplate } from "../domain/template.js";
import { parseDateTime, formatDateTime } from "../util/time.js";
import { UserFacingError } from "../errors.js";
import { extFor } from "../services/media.js";
import { shortId } from "../util/ids.js";
import type { DraftMedia } from "../services/outbox.js";

const numero = z.string().optional().describe("Apelido do número que envia. Padrão: o primeiro.");
const para = z.string().min(1).describe('Nome, telefone, grupo ou "eu" (o seu próprio WhatsApp).');

function mediaKind(mime: string): DraftMedia["tipo"] {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return "document";
}

export function registerSendTools(server: McpServer, ctx: AppContext): void {
  const tz = ctx.config.TZ;

  defineTool(
    server,
    "enviar_texto",
    {
      title: "Enviar texto",
      description:
        "Prepara uma mensagem de texto no WhatsApp. Cria um RASCUNHO: mostre ao usuário o destinatário e o texto exato e só " +
        "chame confirmar_envio depois que ele aprovar. Escreva no estilo do usuário (veja meu_estilo).",
      input: {
        para,
        texto: z.string().min(1).max(4000),
        responder_a: z.string().optional().describe("Id da mensagem a citar (opcional)."),
        numero,
      },
      annotations: WRITE_LOCAL,
    },
    async ({ para: to, texto, responder_a, numero: apelido }) => {
      const entry = await ctx.numbers.get(apelido);
      const r = await resolveOne(ctx, entry, to);
      guardRecipient(ctx, r);
      const d = await ctx.outbox.create({
        numero: entry.apelido,
        instancia: entry.instancia,
        origem: "assistente",
        tipo: "texto",
        responderA: responder_a,
        itens: [{ para: r, formato: "texto", texto, status: "pendente" }],
      });
      return finishDraft(ctx, d);
    },
  );

  defineTool(
    server,
    "enviar_audio",
    {
      title: "Enviar áudio com voz",
      description:
        "Prepara um áudio (mensagem de voz) gerado a partir do texto, com a voz do usuário (clonada) ou a voz escolhida. " +
        "Escreva como se fala: sem emoji, sem link, sem markdown. Cria um RASCUNHO que precisa de confirmar_envio.",
      input: {
        para,
        texto: z.string().min(1).max(2500).describe("O que a voz vai falar."),
        voz: z.string().optional().describe("Id da voz (veja listar_vozes). Padrão: a sua voz."),
        numero,
      },
      annotations: WRITE_LOCAL,
    },
    async ({ para: to, texto, voz, numero: apelido }) => {
      if (voz) await assertVoiceAllowed(ctx, voz);
      if (!ctx.providers.tts.enabled)
        throw new UserFacingError("Áudio desligado: configure TTS_PROVIDER (Kokoro é grátis).", "sem_tts");
      const entry = await ctx.numbers.get(apelido);
      const r = await resolveOne(ctx, entry, to);
      guardRecipient(ctx, r);
      await ctx.usage.ensure("tts_caracteres", texto.length);
      const d = await ctx.outbox.create({
        numero: entry.apelido,
        instancia: entry.instancia,
        origem: "assistente",
        tipo: "audio",
        itens: [{ para: r, formato: "audio", texto, voz, status: "pendente" }],
      });
      return finishDraft(ctx, d);
    },
  );

  defineTool(
    server,
    "enviar_arquivo",
    {
      title: "Enviar arquivo",
      description:
        "Prepara o envio de foto, vídeo, PDF ou outro arquivo (por link público ou base64). Cria um RASCUNHO que precisa de confirmar_envio.",
      input: {
        para,
        url: z.string().url().optional().describe("Link público do arquivo."),
        base64: z.string().optional().describe("Conteúdo em base64 (alternativa ao link)."),
        nome_arquivo: z.string().min(1).max(120).default("arquivo"),
        mimetype: z.string().optional().describe("Ex.: application/pdf, image/jpeg."),
        legenda: z.string().max(1000).optional(),
        numero,
      },
      annotations: WRITE_LOCAL,
    },
    async ({ para: to, url, base64, nome_arquivo, mimetype, legenda, numero: apelido }) => {
      if (!url && !base64) throw new UserFacingError("Passe url ou base64.", "sem_arquivo");
      const entry = await ctx.numbers.get(apelido);
      const r = await resolveOne(ctx, entry, to);
      guardRecipient(ctx, r);
      const mime = mimetype ?? guessMime(nome_arquivo);
      let midia: DraftMedia;
      if (base64) {
        const data = Buffer.from(base64.replace(/^data:[^;]+;base64,/, ""), "base64");
        if (data.length > 60_000_000) throw new UserFacingError("Arquivo grande demais (limite de 60 MB).", "grande");
        const path = await ctx.media.save("saida", `${shortId("a")}.${extFor(mime)}`, data);
        midia = { origem: "arquivo", valor: path, tipo: mediaKind(mime), mimetype: mime, nomeArquivo: nome_arquivo };
      } else {
        midia = { origem: "url", valor: url!, tipo: mediaKind(mime), mimetype: mime, nomeArquivo: nome_arquivo };
      }
      const d = await ctx.outbox.create({
        numero: entry.apelido,
        instancia: entry.instancia,
        origem: "assistente",
        tipo: "arquivo",
        itens: [{ para: r, formato: "arquivo", midia, legenda, status: "pendente" }],
      });
      return finishDraft(ctx, d);
    },
  );

  defineTool(
    server,
    "enviar_em_massa",
    {
      title: "Enviar em massa",
      description:
        "Prepara a mesma mensagem para vários contatos, com {nome} trocado pelo primeiro nome de cada um. Cria UM rascunho do lote, " +
        'que precisa de confirmar_envio. O envio respeita os limites por hora e por dia, com intervalo e "digitando..."; o que passar do ' +
        "limite continua sozinho depois. Use só com quem espera receber (lista de clientes, grupo de amigos), e ofereça um jeito de sair da lista.",
      input: {
        destinatarios: z.array(z.string().min(1)).min(1).max(5000).describe("Nomes ou telefones."),
        texto: z.string().min(1).max(4000).describe("Modelo da mensagem. Pode usar {nome}."),
        numero,
      },
      annotations: WRITE_LOCAL,
    },
    async ({ destinatarios, texto, numero: apelido }) => {
      if (destinatarios.length > ctx.config.BULK_MAX_RECIPIENTS) {
        throw new UserFacingError(
          `Máximo de ${ctx.config.BULK_MAX_RECIPIENTS} destinatários por lote (BULK_MAX_RECIPIENTS).`,
          "lote_grande",
        );
      }
      const entry = await ctx.numbers.get(apelido);
      const ok: Recipient[] = [];
      const problems: string[] = [];
      for (const q of destinatarios) {
        try {
          const r = await resolveOne(ctx, entry, q);
          guardRecipient(ctx, r);
          if (ok.some((x) => x.jid === r.jid)) continue;
          ok.push(r);
        } catch (err) {
          problems.push(`• ${q}: ${(err as Error).message.split("\n")[0]}`);
        }
      }
      if (!ok.length)
        throw new UserFacingError(`Nenhum destinatário válido.\n${problems.join("\n")}`, "sem_destinatarios");
      const d = await ctx.outbox.create({
        numero: entry.apelido,
        instancia: entry.instancia,
        origem: "assistente",
        tipo: "massa",
        descricao: `Lote para ${ok.length} contato(s)`,
        ttlMinutes: Math.max(ctx.config.DRAFT_TTL_MINUTES, 180),
        itens: ok.map((r) => ({
          para: r,
          formato: "texto" as const,
          texto: fillTemplate(texto, { nome: r.isGroup ? "" : r.name }),
          status: "pendente" as const,
        })),
      });
      const usage = await ctx.limiter.usage(entry.instancia);
      const fits = Math.min(usage.restanteHora, usage.restanteDia);
      const pace =
        ok.length > fits
          ? `\nCom os limites atuais saem ${fits} agora; o resto continua sozinho conforme o limite libera (${ctx.config.SEND_LIMIT_PER_HOUR}/hora, ${ctx.config.SEND_LIMIT_PER_DAY}/dia).`
          : "";
      const preview = d.itens
        .slice(0, 3)
        .map((it) => `Para ${describeRecipient(it.para)}: «${it.texto}»`)
        .join("\n");
      return (
        `Rascunho ${d.id}: lote para ${ok.length} contato(s).${pace}\n\nExemplos:\n${preview}` +
        (problems.length ? `\n\nFicaram de fora:\n${problems.join("\n")}` : "") +
        `\n\nMostre isso ao usuário e só chame confirmar_envio com "${d.id}" depois que ele aprovar.`
      );
    },
  );

  defineTool(
    server,
    "confirmar_envio",
    {
      title: "Confirmar envio",
      description:
        "Envia um rascunho, SÓ depois que o usuário viu o destinatário e o conteúdo e disse que pode mandar. " +
        "Com agendar_para, agenda em vez de enviar agora (data e hora no fuso do usuário, ex.: 2026-12-15T09:00).",
      input: {
        rascunho: z.string().min(1).describe("Id do rascunho, ex.: r-1a2b3c"),
        agendar_para: z.string().optional().describe("Data e hora para enviar depois."),
      },
      annotations: SENDS,
    },
    async ({ rascunho, agendar_para }) => {
      const d = await ctx.outbox.get(rascunho);
      if (d.status !== "pendente" && d.status !== "parcial") {
        throw new UserFacingError(
          `O rascunho ${d.id} está "${d.status}". ${d.status === "expirado" ? "Crie de novo." : ""}`.trim(),
          "rascunho_invalido",
        );
      }
      if (agendar_para) {
        const when = parseDateTime(agendar_para, tz);
        if (when.getTime() < ctx.clock().getTime() - 60_000)
          throw new UserFacingError("Essa data já passou.", "data_passada");
        await ctx.outbox.update(d.id, (x) => {
          x.status = "agendado";
          x.agendadoPara = when.toISOString();
          x.motivoAgendamento = "agendado pelo usuário";
        });
        await ctx.audit.write({ acao: "agendar", rascunho: d.id, status: "agendado", detalhe: when.toISOString() });
        return `Agendado: ${d.id} sai em ${formatDateTime(when, tz)}. Para desistir: cancelar_agendado.`;
      }
      if (d.itens.length > 1) {
        ctx.sender.sendInBackground(d.id);
        return `Lote ${d.id} em envio, um por vez, com intervalo e "digitando...". Acompanhe com listar_rascunhos ou status.`;
      }
      const r = await ctx.sender.send(d.id);
      return describeReport(r, tz);
    },
  );

  defineTool(
    server,
    "descartar_rascunho",
    {
      title: "Descartar rascunho",
      description: "Descarta um rascunho que não deve ser enviado.",
      input: { rascunho: z.string().min(1) },
      annotations: WRITE_LOCAL,
    },
    async ({ rascunho }) => {
      const d = await ctx.outbox.update(rascunho, (x) => {
        if (x.status === "enviado" || x.status === "enviando")
          throw new UserFacingError(`O rascunho ${x.id} já foi enviado.`, "ja_enviado");
        x.status = "descartado";
      });
      await ctx.audit.write({ acao: "descartar", rascunho: d.id });
      return `Rascunho ${d.id} descartado.`;
    },
  );

  defineTool(
    server,
    "listar_rascunhos",
    {
      title: "Listar rascunhos",
      description: "Mostra os rascunhos esperando confirmação (e os lotes em andamento).",
      input: { incluir_enviados: z.boolean().default(false) },
      annotations: READ_LOCAL,
    },
    async ({ incluir_enviados }) => {
      const list = await ctx.outbox.list(incluir_enviados ? undefined : ["pendente", "enviando", "parcial"]);
      const recent = list.slice(-20).reverse();
      if (!recent.length) return "Nenhum rascunho pendente.";
      return recent.map((d) => describeDraft(d, tz, false)).join("\n\n");
    },
  );

  defineTool(
    server,
    "listar_agendados",
    {
      title: "Listar agendados",
      description: "Mostra as mensagens agendadas para sair depois.",
      input: {},
      annotations: READ_LOCAL,
    },
    async () => {
      const list = (await ctx.outbox.list(["agendado"])).sort(
        (a, b) => Date.parse(a.agendadoPara!) - Date.parse(b.agendadoPara!),
      );
      if (!list.length) return "Nenhuma mensagem agendada.";
      return list.map((d) => describeDraft(d, tz, false)).join("\n\n");
    },
  );

  defineTool(
    server,
    "cancelar_agendado",
    {
      title: "Cancelar agendado",
      description: "Cancela uma mensagem agendada (ou o resto de um lote que estava esperando o limite).",
      input: { rascunho: z.string().min(1) },
      annotations: WRITE_LOCAL,
    },
    async ({ rascunho }) => {
      const d = await ctx.outbox.update(rascunho, (x) => {
        if (x.status !== "agendado")
          throw new UserFacingError(`O rascunho ${x.id} não está agendado (está "${x.status}").`, "nao_agendado");
        x.status = "descartado";
      });
      await ctx.audit.write({ acao: "cancelar_agendado", rascunho: d.id });
      return `Agendamento ${d.id} cancelado.`;
    },
  );
}

function guessMime(name: string): string {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  const map: Record<string, string> = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    mp4: "video/mp4",
    mov: "video/quicktime",
    mp3: "audio/mpeg",
    ogg: "audio/ogg",
    m4a: "audio/mp4",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    csv: "text/csv",
    txt: "text/plain",
    zip: "application/zip",
  };
  return map[ext] ?? "application/octet-stream";
}
