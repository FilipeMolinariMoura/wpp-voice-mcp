import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AppContext } from "../context.js";
import { defineTool, READ_LOCAL, WRITE_LOCAL } from "./helpers.js";
import { normalizePhone, formatPhone } from "../domain/phone.js";
import { UserFacingError } from "../errors.js";
import { formatDateTime } from "../util/time.js";
import { withinHours } from "../services/attendant.js";

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "use HH:MM");

export function registerAttendantTools(server: McpServer, ctx: AppContext): void {
  const tz = ctx.config.TZ;

  async function describe(): Promise<string> {
    const c = await ctx.attendant.config();
    const now = ctx.clock();
    const paused = c.pausadoAte && Date.parse(c.pausadoAte) > now.getTime();
    const webhook =
      ctx.config.MODE === "hosted" || (ctx.config.PUBLIC_URL && ctx.config.WEBHOOK_SECRET)
        ? "recebendo mensagens"
        : "sem webhook: defina PUBLIC_URL e WEBHOOK_SECRET e reconecte o número";
    return [
      `Atendente de IA: ${c.modo}${paused ? ` · pausado até ${formatDateTime(new Date(c.pausadoAte!), tz)}` : ""}`,
      `Modo automático vale: ${c.horario.dias.map((d) => DIAS[d]).join(", ")} das ${c.horario.inicio} às ${c.horario.fim} (agora: ${withinHours(c, now, tz) ? "dentro" : "fora"} do horário)`,
      `Só estes contatos no automático: ${c.somenteContatos.length ? c.somenteContatos.map(formatPhone).join(", ") : "todos"}`,
      `Grupos: ${c.responderGrupos ? "responde" : "ignora"} · Pedido de humano: ${c.palavrasHumano.slice(0, 6).join(", ")}`,
      `Modelo: ${c.modelo ?? ctx.config.ATTENDANT_MODEL}${ctx.providers.llm.enabled ? "" : " (falta OPENROUTER_API_KEY)"} · Conexão: ${webhook}`,
      c.instrucoes ? `Instruções: ${c.instrucoes}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  defineTool(
    server,
    "configurar_atendente",
    {
      title: "Configurar atendente de IA",
      description:
        "Liga e ajusta o atendente que responde clientes no seu WhatsApp usando o seu perfil e a base de conhecimento. " +
        'Modo "rascunho" (padrão recomendado): ele escreve a resposta e te avisa no seu WhatsApp para você aprovar. ' +
        'Modo "automatico": envia sozinho, mas só no horário e para os contatos definidos; fora disso, vira rascunho. "desligado" para parar.',
      input: {
        modo: z.enum(["desligado", "rascunho", "automatico"]).optional(),
        horario_inicio: hhmm.optional(),
        horario_fim: hhmm.optional(),
        dias_semana: z.array(z.number().int().min(0).max(6)).max(7).optional().describe("0=domingo ... 6=sábado"),
        somente_contatos: z
          .array(z.string())
          .max(500)
          .optional()
          .describe("Telefones liberados no modo automático (vazio = todos)."),
        responder_grupos: z.boolean().optional(),
        palavras_humano: z
          .array(z.string().min(2))
          .max(30)
          .optional()
          .describe("Frases que fazem o atendente chamar você."),
        instrucoes: z.string().max(3000).optional().describe("Regras extras do dono para o atendente."),
        modelo: z.string().optional().describe("Modelo do OpenRouter (padrão do servidor)."),
      },
      annotations: WRITE_LOCAL,
    },
    async (a) => {
      if ((a.modo === "rascunho" || a.modo === "automatico") && !ctx.providers.llm.enabled) {
        throw new UserFacingError("O atendente precisa de OPENROUTER_API_KEY configurada no servidor.", "sem_llm");
      }
      const cur = await ctx.attendant.config();
      let phones: string[] | undefined;
      if (a.somente_contatos) {
        phones = [];
        for (const p of a.somente_contatos) {
          const n = normalizePhone(p);
          if (!n) throw new UserFacingError(`Telefone inválido na lista: ${p}`, "telefone_invalido");
          phones.push(n);
        }
      }
      await ctx.attendant.configure({
        modo: a.modo,
        horario: {
          inicio: a.horario_inicio ?? cur.horario.inicio,
          fim: a.horario_fim ?? cur.horario.fim,
          dias: a.dias_semana ?? cur.horario.dias,
        },
        somenteContatos: phones,
        responderGrupos: a.responder_grupos,
        palavrasHumano: a.palavras_humano,
        instrucoes: a.instrucoes,
        modelo: a.modelo,
      });
      const profile = ctx.knowledge.profileText(await ctx.knowledge.profile());
      const tip = profile
        ? ""
        : "\n\nDica: preencha definir_meu_perfil e adicione conteúdos com base_adicionar para o atendente ter o que responder.";
      return `${await describe()}${tip}`;
    },
  );

  defineTool(
    server,
    "status_atendente",
    {
      title: "Status do atendente",
      description: "Mostra como o atendente de IA está configurado e quantas respostas ele deu no mês.",
      input: {},
      annotations: READ_LOCAL,
    },
    async () => {
      const snap = await ctx.usage.snapshot();
      const item = snap.itens.find((i) => i.metrica === "atendente_respostas")!;
      const drafts = (await ctx.outbox.list(["pendente"])).filter((d) => d.origem === "atendente");
      return `${await describe()}\nRespostas em ${snap.mes}: ${item.uso}${item.limite ? ` de ${item.limite}` : ""} · rascunhos do atendente esperando você: ${drafts.length}`;
    },
  );

  defineTool(
    server,
    "pausar_atendente",
    {
      title: "Pausar atendente",
      description: "Pausa o atendente por algumas horas (ou retoma, com retomar: true).",
      input: {
        horas: z
          .number()
          .min(0.25)
          .max(24 * 30)
          .default(2),
        retomar: z.boolean().default(false),
      },
      annotations: WRITE_LOCAL,
    },
    async ({ horas, retomar }) => {
      const c = await ctx.attendant.pause(retomar ? null : horas);
      return retomar ? "Atendente retomado." : `Atendente pausado até ${formatDateTime(new Date(c.pausadoAte!), tz)}.`;
    },
  );
}
