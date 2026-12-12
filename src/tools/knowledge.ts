import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AppContext } from "../context.js";
import { defineTool, READ_LOCAL, WRITE_LOCAL, WRITE_REMOTE } from "./helpers.js";
import { PROFILE_LABELS, type Profile } from "../services/knowledge.js";
import { safeFetch } from "../services/safe-fetch.js";
import { pdfToText } from "../services/media.js";
import { htmlToText, truncate } from "../util/text.js";
import { UserFacingError } from "../errors.js";
import { formatDateTime } from "../util/time.js";

const field = (d: string) => z.string().max(4000).optional().describe(`${d} (texto vazio apaga o campo).`);

export function registerKnowledgeTools(server: McpServer, ctx: AppContext): void {
  const tz = ctx.config.TZ;

  defineTool(
    server,
    "definir_meu_perfil",
    {
      title: "Definir meu perfil",
      description:
        "Guarda quem você é e como é o seu negócio. O atendente de IA e os rascunhos usam isso. Só os campos enviados mudam.",
      input: {
        quem_sou: field("Quem você é, em poucas linhas"),
        negocio: field("O que o negócio faz e para quem"),
        tom: field('Tom de voz ("próximo e bem-humorado", "formal")'),
        servicos: field("Serviços e produtos"),
        precos: field("Preços e condições"),
        horarios: field("Horários de atendimento"),
        links: field("Site, Instagram, catálogo, agenda"),
        endereco: field("Endereço"),
        extras: field("Outras regras e informações"),
      },
      annotations: WRITE_LOCAL,
    },
    async (a) => {
      const patch: Partial<Profile> = {
        quemSou: a.quem_sou,
        negocio: a.negocio,
        tom: a.tom,
        servicos: a.servicos,
        precos: a.precos,
        horarios: a.horarios,
        links: a.links,
        endereco: a.endereco,
        extras: a.extras,
      };
      const p = await ctx.knowledge.setProfile(patch);
      return `Perfil atualizado.\n\n${ctx.knowledge.profileText(p) || "(vazio)"}`;
    },
  );

  defineTool(
    server,
    "base_adicionar",
    {
      title: "Adicionar à base de conhecimento",
      description:
        "Adiciona um conteúdo à base de conhecimento: texto, link (página ou PDF, buscado pelo servidor com proteção) ou PDF em base64. " +
        "Ex.: cardápio, tabela de preços, perguntas frequentes, política de trocas.",
      input: {
        titulo: z.string().max(120).default(""),
        texto: z.string().max(200_000).optional(),
        url: z.string().url().optional(),
        pdf_base64: z.string().optional(),
      },
      annotations: WRITE_REMOTE,
    },
    async ({ titulo, texto, url, pdf_base64 }) => {
      let doc;
      if (texto) doc = await ctx.knowledge.add(titulo, texto, "texto");
      else if (url) {
        const r = await safeFetch(url, ctx.config.KB_MAX_URL_BYTES);
        const ct = r.contentType.toLowerCase();
        let body: string;
        let origem: "url" | "pdf" = "url";
        if (ct.includes("pdf") || r.data.subarray(0, 4).toString() === "%PDF") {
          body = await pdfToText(r.data, 200_000);
          origem = "pdf";
        } else if (ct.includes("html") || /^\s*</.test(r.data.subarray(0, 200).toString())) {
          const html = r.data.toString("utf8");
          const t = /<title[^>]*>([^<]*)<\/title>/i.exec(html)?.[1]?.trim();
          body = htmlToText(html);
          titulo = titulo || t || url;
        } else if (ct.startsWith("text/") || ct.includes("json")) body = r.data.toString("utf8");
        else throw new UserFacingError(`Não sei ler este tipo de conteúdo (${ct || "desconhecido"}).`, "formato");
        doc = await ctx.knowledge.add(titulo || url, body, origem, r.url);
      } else if (pdf_base64) {
        const data = Buffer.from(pdf_base64.replace(/^data:[^;]+;base64,/, ""), "base64");
        if (data.length > ctx.config.KB_MAX_URL_BYTES) throw new UserFacingError("PDF grande demais.", "grande");
        doc = await ctx.knowledge.add(titulo || "PDF", await pdfToText(data, 200_000), "pdf");
      } else throw new UserFacingError("Passe texto, url ou pdf_base64.", "sem_conteudo");
      return `Adicionado à base: ${doc.id} · "${doc.titulo}" (${doc.caracteres} caracteres, ${doc.trechos.length} trecho(s)).`;
    },
  );

  defineTool(
    server,
    "base_buscar",
    {
      title: "Buscar na base de conhecimento",
      description: "Busca na base de conhecimento os trechos mais relevantes para uma pergunta.",
      input: { consulta: z.string().min(2), limite: z.number().int().min(1).max(10).default(5) },
      annotations: READ_LOCAL,
    },
    async ({ consulta, limite }) => {
      const hits = await ctx.knowledge.search(consulta, limite);
      if (!hits.length) return "Nada encontrado na base para essa pergunta.";
      return hits
        .map(
          (h, i) => `${i + 1}. [${h.meta.titulo} · ${h.meta.docId}] (relevância ${h.score})\n${truncate(h.text, 1200)}`,
        )
        .join("\n\n");
    },
  );

  defineTool(
    server,
    "base_listar",
    {
      title: "Listar base de conhecimento",
      description: "Lista os documentos da base de conhecimento e mostra o seu perfil.",
      input: {},
      annotations: READ_LOCAL,
    },
    async () => {
      const docs = await ctx.knowledge.list();
      const p = await ctx.knowledge.profile();
      const profile = ctx.knowledge.profileText(p);
      const filled = (Object.keys(PROFILE_LABELS) as (keyof typeof PROFILE_LABELS)[]).filter((k) => p[k]).length;
      return (
        `Perfil: ${filled} de ${Object.keys(PROFILE_LABELS).length} campos preenchidos.${profile ? `\n${truncate(profile, 1500)}` : " Use definir_meu_perfil."}\n\n` +
        (docs.length
          ? `Documentos (${docs.length}):\n${docs.map((d) => `• ${d.id} · ${d.titulo} · ${d.origem}${d.fonte ? ` · ${d.fonte}` : ""} · ${formatDateTime(new Date(d.criadoEm), tz)}`).join("\n")}`
          : "Nenhum documento na base. Use base_adicionar.")
      );
    },
  );

  defineTool(
    server,
    "base_remover",
    {
      title: "Remover da base de conhecimento",
      description: "Remove um documento da base de conhecimento.",
      input: { id: z.string().min(1) },
      annotations: { ...WRITE_LOCAL, destructiveHint: true },
    },
    async ({ id }) => {
      const d = await ctx.knowledge.remove(id);
      return `Removido: ${d.id} · ${d.titulo}.`;
    },
  );
}
