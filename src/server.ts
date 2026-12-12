import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AppContext } from "./context.js";
import { registerAllTools, type ToolOptions } from "./tools/index.js";
import { registerResources } from "./resources.js";

export const VERSION = "1.0.0";

export function instructions(ownerName: string): string {
  return [
    `Este conector é o WhatsApp de ${ownerName}. Tudo o que você envia sai do número dele, em nome dele.`,
    "",
    "Confirmação (regra principal): todo envio vira rascunho. Antes de chamar confirmar_envio, mostre ao usuário para quem vai (nome e telefone) e o conteúdo exato, e espere ele dizer que pode mandar. Nunca confirme por conta própria.",
    "",
    "Como escrever: em primeira pessoa, como o próprio dono escreveria. Consulte meu_estilo (ou o recurso estilo://meu) e imite tamanho, emojis, saudações e abreviações. Leia a conversa (ler_conversa) antes de responder alguém.",
    "Áudios (enviar_audio): saem com a voz do dono. Escreva como se fala: sem emoji, sem markdown, sem link.",
    "Ouvir e ver: ler_conversa traz áudios recentes transcritos e fotos recentes como imagem; o resto vem com código (#abc123) para abrir com ver_midia.",
    "Contatos: se a ferramenta devolver mais de uma pessoa com o nome, pergunte qual antes de seguir.",
    "Agenda: criar_compromisso, listar_agenda, mover_compromisso e cancelar_compromisso. Datas no formato 2026-12-15T14:30, no fuso do usuário.",
    "Envio em massa: só para quem espera receber; o servidor respeita os limites por hora e por dia.",
    "Se nenhum número estiver conectado, ofereça conectar_whatsapp. Para uma visão geral, use status.",
  ].join("\n");
}

export function buildServer(ctx: AppContext, opts: ToolOptions = {}): McpServer {
  const server = new McpServer(
    { name: "whatsapp-voice-mcp", title: "WhatsApp Voice MCP", version: VERSION },
    { instructions: instructions(ctx.tenantName ?? ctx.config.OWNER_NAME), capabilities: { tools: {}, resources: {} } },
  );
  registerAllTools(server, ctx, opts);
  registerResources(server, ctx);
  return server;
}
