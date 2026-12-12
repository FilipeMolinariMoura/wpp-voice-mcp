import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AppContext } from "../context.js";
import { ref } from "../services/numbers.js";
import { defineTool, READ, READ_LOCAL, WRITE_LOCAL } from "./helpers.js";
import { resolveOne } from "./common.js";
import { analyzeStyle, describeStyle } from "../domain/style.js";
import { describeRecipient } from "../domain/recipients.js";
import { formatPhone } from "../domain/phone.js";
import { formatDateTime } from "../util/time.js";

export function registerProfileTools(server: McpServer, ctx: AppContext): void {
  const tz = ctx.config.TZ;

  defineTool(
    server,
    "aprender_meu_estilo",
    {
      title: "Aprender meu estilo",
      description:
        "Lê as mensagens que VOCÊ enviou nas conversas recentes e monta um perfil do seu jeito de escrever (tamanho, emojis, " +
        "saudações, despedidas, risada, abreviações, pontuação). Só guarda estatísticas, não guarda as mensagens.",
      input: {
        conversas: z.number().int().min(1).max(60).default(20),
        mensagens_por_conversa: z.number().int().min(10).max(200).default(60),
        numero: z.string().optional(),
      },
      annotations: READ,
    },
    async ({ conversas, mensagens_por_conversa, numero }) => {
      const entry = await ctx.numbers.get(numero);
      const inst = ref(entry);
      const chats = (await ctx.providers.wa.listChats(inst, conversas * 2))
        .filter((c) => !c.isGroup)
        .slice(0, conversas);
      const mine: string[] = [];
      for (const c of chats) {
        const msgs = await ctx.providers.wa.getMessages(inst, c.jid, mensagens_por_conversa).catch(() => []);
        for (const m of msgs) if (m.fromMe && m.kind === "texto" && m.text) mine.push(m.text);
      }
      const perfil = analyzeStyle(mine, ctx.clock());
      await ctx.style.write({ perfil });
      return `Analisei ${perfil.amostras} mensagens suas em ${chats.length} conversas.\n\n${describeStyle(perfil)}`;
    },
  );

  defineTool(
    server,
    "meu_estilo",
    {
      title: "Meu estilo de escrita",
      description: "Mostra o guia do seu jeito de escrever. Consulte antes de redigir mensagens em seu nome.",
      input: {},
      annotations: READ_LOCAL,
    },
    async () => {
      const { perfil } = await ctx.style.read();
      if (!perfil) return "Ainda não aprendi o seu estilo. Use aprender_meu_estilo.";
      return `Seu estilo (atualizado em ${formatDateTime(new Date(perfil.atualizadoEm), tz)}):\n${describeStyle(perfil)}`;
    },
  );

  defineTool(
    server,
    "anotar_contato",
    {
      title: "Anotar sobre contato",
      description:
        'Guarda uma anotação sobre um contato ("prefere áudio", "aniversário 12/03", "cliente desde 2022"). Usada nas próximas conversas e pelo atendente.',
      input: { contato: z.string().min(1), nota: z.string().min(1).max(1000), numero: z.string().optional() },
      annotations: WRITE_LOCAL,
    },
    async ({ contato, nota, numero }) => {
      const entry = await ctx.numbers.get(numero);
      const r = await resolveOne(ctx, entry, contato);
      const n = await ctx.notes.add(r.phone ?? r.jid, r.name, nota);
      return `Anotado sobre ${describeRecipient(r)} (${n.id}).`;
    },
  );

  defineTool(
    server,
    "ver_anotacoes",
    {
      title: "Ver anotações",
      description: "Mostra as anotações de um contato, ou de todos se nenhum for informado.",
      input: { contato: z.string().optional(), numero: z.string().optional() },
      annotations: READ_LOCAL,
    },
    async ({ contato, numero }) => {
      if (contato) {
        const entry = await ctx.numbers.get(numero);
        const r = await resolveOne(ctx, entry, contato);
        const c = await ctx.notes.get(r.phone ?? r.jid);
        if (!c?.notas.length) return `Nenhuma anotação sobre ${describeRecipient(r)}.`;
        return `Anotações sobre ${describeRecipient(r)}:\n${c.notas.map((n) => `- ${n.texto} (${formatDateTime(new Date(n.em), tz)})`).join("\n")}`;
      }
      const all = Object.entries(await ctx.notes.all()).filter(([, c]) => c.notas.length);
      if (!all.length) return "Nenhuma anotação ainda.";
      return all
        .map(
          ([key, c]) =>
            `${c.nome ?? key}${/^\d+$/.test(key) ? ` (${formatPhone(key)})` : ""}:\n${c.notas
              .slice(-5)
              .map((n) => `  - ${n.texto}`)
              .join("\n")}`,
        )
        .join("\n");
    },
  );

  defineTool(
    server,
    "status",
    {
      title: "Status",
      description:
        "Mostra conexão dos números, limites de envio, consumo do mês, rascunhos, agendados, voz e atendente.",
      input: {},
      annotations: READ,
    },
    async () => {
      const nums = await ctx.numbers.list();
      const lines: string[] = [
        `Modo: ${ctx.config.MODE === "hosted" ? "Tudo pronto (hospedado)" : "auto-hospedado"}${ctx.config.DRY_RUN ? " · SIMULAÇÃO (DRY_RUN): nada sai de verdade" : ""}`,
      ];
      for (const e of nums) {
        const st = await ctx.providers.wa.connectionState(ref(e));
        const u = await ctx.limiter.usage(e.instancia);
        lines.push(
          `WhatsApp "${e.apelido}": ${st} · enviados ${u.ultimaHora}/${ctx.config.SEND_LIMIT_PER_HOUR} na última hora, ${u.ultimas24h}/${ctx.config.SEND_LIMIT_PER_DAY} em 24 h`,
        );
      }
      if (!nums.length) lines.push("WhatsApp: nenhum número conectado (use conectar_whatsapp).");
      const snap = await ctx.usage.snapshot();
      lines.push(`Consumo de ${snap.mes}:`);
      for (const i of snap.itens) lines.push(`  ${i.rotulo}: ${i.uso}${i.limite ? ` de ${i.limite}` : ""}`);
      const pend = await ctx.outbox.list(["pendente", "parcial", "enviando"]);
      const sched = await ctx.outbox.list(["agendado"]);
      lines.push(`Rascunhos pendentes: ${pend.length} · agendados: ${sched.length}`);
      const v = await ctx.voice.get();
      lines.push(
        `Voz: ${ctx.providers.tts.name}${v.vozId ? ` · ${v.nome ?? v.vozId}${v.clonada ? " (clonada)" : ""}` : ctx.providers.tts.defaultVoice ? ` · ${ctx.providers.tts.defaultVoice}` : ""} · transcrição: ${ctx.providers.stt.name}`,
      );
      const a = await ctx.attendant.config();
      const paused = a.pausadoAte && Date.parse(a.pausadoAte) > ctx.clock().getTime();
      lines.push(
        `Atendente de IA: ${a.modo}${paused ? ` (pausado até ${formatDateTime(new Date(a.pausadoAte!), tz)})` : ""}`,
      );
      lines.push(
        `Envio: ${ctx.config.CONFIRMATION_MODE === "draft" ? "sempre com confirmação" : "direto"} · "digitando...": ${ctx.config.TYPING_SIMULATION ? "sim" : "não"}`,
      );
      return lines.join("\n");
    },
  );
}
