import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AppContext } from "../context.js";
import { defineTool, READ_LOCAL, WRITE_LOCAL } from "./helpers.js";
import { finishDraft, guardRecipient, resolveOne } from "./common.js";
import { parseDateTime, formatDateTime } from "../util/time.js";
import type { Appointment } from "../services/agenda.js";
import { describeRecipient } from "../domain/recipients.js";

export function icsUrl(ctx: AppContext, secret: string): string | null {
  if (!ctx.config.PUBLIC_URL) return null;
  return `${ctx.config.PUBLIC_URL.replace(/\/+$/, "")}/agenda/${ctx.tenantId}.${secret}.ics`;
}

function describe(a: Appointment, tz: string): string {
  const start = new Date(a.inicio);
  const min = Math.round((Date.parse(a.fim) - start.getTime()) / 60_000);
  return `${a.id} · ${formatDateTime(start, tz)} (${min} min) · ${a.titulo}${a.contato ? ` · com ${a.contato.nome}` : ""}${a.local ? ` · ${a.local}` : ""}${a.status === "cancelado" ? " · CANCELADO" : ""}`;
}

export function registerAgendaTools(server: McpServer, ctx: AppContext): void {
  const tz = ctx.config.TZ;

  async function notifyContact(a: Appointment, text: string): Promise<string> {
    if (!a.contato) return "";
    const entry = await ctx.numbers.get();
    const r = await resolveOne(ctx, entry, a.contato.telefone ?? a.contato.jid);
    guardRecipient(ctx, r);
    const d = await ctx.outbox.create({
      numero: entry.apelido,
      instancia: entry.instancia,
      origem: "agenda",
      tipo: "texto",
      itens: [{ para: r, formato: "texto", texto: text, status: "pendente" }],
    });
    return `\n\nAviso para o contato:\n${await finishDraft(ctx, d)}`;
  }

  defineTool(
    server,
    "criar_compromisso",
    {
      title: "Criar compromisso",
      description:
        "Cria um compromisso na sua agenda. Você recebe lembrete no seu WhatsApp antes. Opcionalmente prepara um aviso para o contato (como rascunho). " +
        "Datas no seu fuso, ex.: 2026-12-15T14:30.",
      input: {
        titulo: z.string().min(1).max(200),
        inicio: z.string().describe("Data e hora de início."),
        duracao_minutos: z
          .number()
          .int()
          .min(5)
          .max(24 * 60)
          .default(60),
        contato: z.string().optional().describe("Com quem (nome ou telefone)."),
        local: z.string().max(300).optional(),
        notas: z.string().max(2000).optional(),
        lembretes_minutos: z
          .array(z.number().int().min(1).max(10080))
          .max(5)
          .optional()
          .describe("Minutos antes para lembrar. Padrão do servidor."),
        avisar_contato: z
          .boolean()
          .default(false)
          .describe("Preparar mensagem de confirmação para o contato (rascunho)."),
      },
      annotations: WRITE_LOCAL,
    },
    async ({ titulo, inicio, duracao_minutos, contato, local, notas, lembretes_minutos, avisar_contato }) => {
      const start = parseDateTime(inicio, tz);
      const end = new Date(start.getTime() + duracao_minutos * 60_000);
      let who: Appointment["contato"];
      if (contato) {
        const r = await resolveOne(ctx, await ctx.numbers.get(), contato);
        who = { nome: r.name, telefone: r.phone, jid: r.jid };
      }
      const clash = await ctx.agenda.conflicts(start, end);
      const a = await ctx.agenda.create({
        titulo,
        inicio: start.toISOString(),
        fim: end.toISOString(),
        contato: who,
        local,
        notas,
        lembretesMinutos: lembretes_minutos ?? ctx.config.reminderMinutes,
      });
      let out = `Compromisso criado: ${describe(a, tz)}.\nLembrete no seu WhatsApp ${a.lembretesMinutos.map((m) => `${m} min`).join(" e ")} antes.`;
      if (clash.length) out += `\n⚠️ Conflita com: ${clash.map((c) => describe(c, tz)).join("; ")}`;
      if (avisar_contato && who) {
        out += await notifyContact(
          a,
          `Oi, ${who.nome.split(" ")[0]}! Confirmando: ${titulo}, ${formatDateTime(start, tz)}${local ? `, em ${local}` : ""}. Qualquer coisa me avisa.`,
        );
      }
      return out;
    },
  );

  defineTool(
    server,
    "listar_agenda",
    {
      title: "Listar agenda",
      description:
        "Mostra os compromissos de um período (padrão: próximos 14 dias) e o link para assinar a agenda no Google, Apple ou Outlook.",
      input: {
        de: z.string().optional().describe("Início do período (padrão: agora)."),
        ate: z.string().optional().describe("Fim do período (padrão: daqui a 14 dias)."),
        incluir_cancelados: z.boolean().default(false),
      },
      annotations: READ_LOCAL,
    },
    async ({ de, ate, incluir_cancelados }) => {
      const from = de ? parseDateTime(de, tz) : ctx.clock();
      const to = ate ? parseDateTime(ate, tz) : new Date(from.getTime() + 14 * 86_400_000);
      const list = await ctx.agenda.list(from, to, incluir_cancelados);
      const url = icsUrl(ctx, await ctx.agenda.icsSecret());
      const feed = url
        ? `\n\nAssinar no Google Agenda, Apple ou Outlook (link secreto, não compartilhe):\n${url}`
        : "\n\n(Defina PUBLIC_URL para ter o link .ics de assinatura.)";
      if (!list.length) return `Nada na agenda entre ${formatDateTime(from, tz)} e ${formatDateTime(to, tz)}.${feed}`;
      return `Agenda:\n${list.map((a) => `• ${describe(a, tz)}`).join("\n")}${feed}`;
    },
  );

  defineTool(
    server,
    "mover_compromisso",
    {
      title: "Mover compromisso",
      description: "Muda a data e hora de um compromisso. Opcionalmente prepara um aviso ao contato (rascunho).",
      input: {
        id: z.string().min(1),
        novo_inicio: z.string(),
        duracao_minutos: z
          .number()
          .int()
          .min(5)
          .max(24 * 60)
          .optional()
          .describe("Padrão: a mesma duração."),
        avisar_contato: z.boolean().default(false),
      },
      annotations: WRITE_LOCAL,
    },
    async ({ id, novo_inicio, duracao_minutos, avisar_contato }) => {
      const old = await ctx.agenda.get(id);
      const start = parseDateTime(novo_inicio, tz);
      const dur = duracao_minutos ?? Math.round((Date.parse(old.fim) - Date.parse(old.inicio)) / 60_000);
      const end = new Date(start.getTime() + dur * 60_000);
      const clash = await ctx.agenda.conflicts(start, end, old.id);
      const a = await ctx.agenda.move(old.id, start, end);
      let out = `Movido: ${describe(a, tz)}.`;
      if (clash.length) out += `\n⚠️ Conflita com: ${clash.map((c) => describe(c, tz)).join("; ")}`;
      if (avisar_contato && a.contato) {
        out += await notifyContact(
          a,
          `Oi, ${a.contato.nome.split(" ")[0]}! Precisei mudar o horário: ${a.titulo} agora fica ${formatDateTime(start, tz)}. Pode ser?`,
        );
      }
      return out;
    },
  );

  defineTool(
    server,
    "cancelar_compromisso",
    {
      title: "Cancelar compromisso",
      description:
        "Cancela um compromisso (some do .ics como cancelado). Opcionalmente prepara um aviso ao contato (rascunho).",
      input: {
        id: z.string().min(1),
        avisar_contato: z.boolean().default(false),
        motivo: z.string().max(300).optional(),
      },
      annotations: WRITE_LOCAL,
    },
    async ({ id, avisar_contato, motivo }) => {
      const a = await ctx.agenda.cancel(id);
      let out = `Cancelado: ${describe(a, tz)}.`;
      if (avisar_contato && a.contato) {
        out += await notifyContact(
          a,
          `Oi, ${a.contato.nome.split(" ")[0]}! Vou precisar cancelar ${a.titulo} de ${formatDateTime(new Date(a.inicio), tz)}${motivo ? ` (${motivo})` : ""}. Depois a gente remarca.`,
        );
      } else if (a.contato)
        out += `\nO contato era ${describeRecipient({ jid: a.contato.jid, name: a.contato.nome, phone: a.contato.telefone, isGroup: false })}.`;
      return out;
    },
  );
}
