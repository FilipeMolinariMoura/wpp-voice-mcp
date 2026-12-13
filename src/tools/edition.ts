import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AppContext } from "../context.js";
import { defineTool, READ } from "./helpers.js";
import { resolveOne } from "./common.js";
import { describeRecipient } from "../domain/recipients.js";

/**
 * Edições do conector.
 * - completa: o produto inteiro (envio com aprovação, voz, mídia, atendente), em /mcp.
 * - essencial: a do diretório do Claude, em /essencial/mcp. Só lê, organiza e prepara respostas;
 *   não envia nada pelo WhatsApp, não gera áudio, imagem nem vídeo. Quem envia é o próprio usuário,
 *   pelo link wa.me que abre o WhatsApp dele com o texto pronto.
 */
export type Edition = "completa" | "essencial";

export const ESSENCIAL_TOOLS: ReadonlySet<string> = new Set([
  "listar_numeros",
  "conversas_recentes",
  "ler_conversa",
  "ver_midia",
  "buscar_contato",
  "aprender_meu_estilo",
  "meu_estilo",
  "anotar_contato",
  "ver_anotacoes",
  "definir_meu_perfil",
  "base_adicionar",
  "base_buscar",
  "base_listar",
  "base_remover",
  "preparar_resposta",
]);

/** Descrições que, na edição completa, citam o atendente ou o envio. */
const ESSENCIAL_DESCRIPTIONS: Record<string, string> = {
  buscar_contato: "Procura contatos e grupos por nome ou telefone. Use para ter certeza de quem é a pessoa.",
  definir_meu_perfil:
    "Guarda quem você é e como é o seu negócio, para as respostas preparadas saírem no seu tom. Só os campos enviados mudam.",
  meu_estilo: "Mostra o guia do seu jeito de escrever: tamanho das mensagens, emojis, saudações e abreviações.",
  ler_conversa:
    "Lê as últimas mensagens com uma pessoa ou grupo. Áudios recentes vêm transcritos e fotos recentes vêm como imagem. " +
    "Vídeos, PDFs e mídias mais antigas vêm com um código (#abc123), que ver_midia abre.",
  anotar_contato:
    'Guarda uma anotação sobre um contato ("prefere ligação", "aniversário 12/03", "cliente desde 2022"). Usada nas próximas conversas.',
};

/** Servidor que só aceita as ferramentas da edição (as demais nem chegam a ser registradas). */
export function serverForEdition(server: McpServer, edition: Edition): McpServer {
  if (edition === "completa") return server;
  return new Proxy(server, {
    get(target, prop) {
      if (prop === "registerTool") {
        return (name: string, config: { description?: string }, cb: unknown) => {
          if (!ESSENCIAL_TOOLS.has(name)) return undefined;
          const description = ESSENCIAL_DESCRIPTIONS[name] ?? config.description;
          return (target.registerTool as unknown as (n: string, c: unknown, f: unknown) => unknown)(
            name,
            { ...config, description },
            cb,
          );
        };
      }
      const v = Reflect.get(target, prop, target) as unknown;
      return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    },
  });
}

/** Link que abre a conversa no WhatsApp do usuário com o texto pronto; quem toca em enviar é ele. */
export function waLink(phone: string, texto: string): string {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`;
}

export function registerEssencialTools(server: McpServer, ctx: AppContext): void {
  defineTool(
    server,
    "preparar_resposta",
    {
      title: "Preparar resposta",
      description:
        "Prepara uma mensagem para você enviar do seu próprio WhatsApp. Não envia nada: devolve o destinatário, o texto " +
        "e um link que abre a conversa no WhatsApp com o texto pronto, para você revisar e tocar em enviar.",
      input: {
        para: z.string().min(1).describe('Nome, telefone ou grupo. "eu" para o seu próprio número.'),
        texto: z.string().min(1).max(4000),
        numero: z.string().optional().describe("Apelido do número (quando há mais de um). Padrão: o primeiro."),
      },
      annotations: READ,
    },
    async ({ para, texto, numero }) => {
      const entry = await ctx.numbers.get(numero);
      const r = await resolveOne(ctx, entry, para);
      const lines = [`Para: ${describeRecipient(r)}`, `Texto: «${texto}»`];
      if (r.phone) lines.push(`Abrir no WhatsApp para enviar: ${waLink(r.phone, texto)}`);
      else lines.push("Grupos não abrem por link: copie o texto e cole na conversa do grupo.");
      lines.push("Nada foi enviado. O envio é feito por você, no WhatsApp.");
      return lines.join("\n");
    },
  );
}
