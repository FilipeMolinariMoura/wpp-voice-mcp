import { type McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AppContext } from "./context.js";
import { describeStyle } from "./domain/style.js";

/** Recursos MCP: o assistente pode ler o seu estilo, o seu perfil e a base sem chamar ferramenta. */
export function registerResources(server: McpServer, ctx: AppContext): void {
  server.registerResource(
    "meu_estilo",
    "estilo://meu",
    {
      title: "Meu estilo de escrita",
      description: "Guia do jeito de escrever do dono, aprendido das mensagens dele.",
      mimeType: "text/plain",
    },
    async (uri) => {
      const { perfil } = await ctx.style.read();
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/plain",
            text: perfil ? describeStyle(perfil) : "Estilo ainda não aprendido (use aprender_meu_estilo).",
          },
        ],
      };
    },
  );

  server.registerResource(
    "meu_perfil",
    "perfil://meu",
    { title: "Meu perfil", description: "Quem é o dono e como é o negócio.", mimeType: "text/plain" },
    async (uri) => {
      const t = ctx.knowledge.profileText(await ctx.knowledge.profile());
      return {
        contents: [{ uri: uri.href, mimeType: "text/plain", text: t || "Perfil vazio (use definir_meu_perfil)." }],
      };
    },
  );

  server.registerResource(
    "base_documentos",
    "base://documentos",
    { title: "Base de conhecimento", description: "Lista dos documentos da base.", mimeType: "text/plain" },
    async (uri) => {
      const docs = await ctx.knowledge.list();
      const text = docs.length ? docs.map((d) => `${d.id}\t${d.titulo}\t${d.origem}`).join("\n") : "Base vazia.";
      return { contents: [{ uri: uri.href, mimeType: "text/plain", text }] };
    },
  );

  server.registerResource(
    "base_documento",
    new ResourceTemplate("base://documento/{id}", {
      list: async () => ({
        resources: (await ctx.knowledge.list()).map((d) => ({
          uri: `base://documento/${d.id}`,
          name: d.titulo,
          mimeType: "text/plain",
        })),
      }),
    }),
    {
      title: "Documento da base",
      description: "Conteúdo completo de um documento da base de conhecimento.",
      mimeType: "text/plain",
    },
    async (uri, vars) => {
      const d = await ctx.knowledge.get(String(vars.id));
      return {
        contents: [{ uri: uri.href, mimeType: "text/plain", text: `${d.titulo}\n\n${d.trechos.join("\n\n")}` }],
      };
    },
  );
}
