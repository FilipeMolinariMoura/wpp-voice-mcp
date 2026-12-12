import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AppContext } from "../context.js";
import { defineTool, READ_LOCAL, WRITE_REMOTE, type Content } from "./helpers.js";
import { finishDraft, guardRecipient, resolveOne } from "./common.js";
import { SUGGESTED_MODELS } from "../providers/ai/openrouter.js";
import { UserFacingError } from "../errors.js";
import { shortId } from "../util/ids.js";
import { extFor } from "../services/media.js";
import { JsonStore } from "../util/store.js";
import { join } from "node:path";
import { sleep } from "../util/async.js";

const proporcao = z.enum(["1:1", "9:16", "16:9", "4:3", "3:4", "3:2", "2:3"]);

interface VideoRecord {
  id: string;
  prompt: string;
  modelo: string;
  criadoEm: string;
  status: string;
  arquivo?: string;
}

export function registerMediaGenTools(
  server: McpServer,
  ctx: AppContext,
  opts: { sleep?: (ms: number) => Promise<void> } = {},
): void {
  const wait = opts.sleep ?? sleep;
  const videos = new JsonStore<{ videos: VideoRecord[] }>(join(ctx.dataDir, "videos.json"), () => ({ videos: [] }));

  async function draftFor(to: string, path: string, mime: string, name: string, caption?: string): Promise<string> {
    const entry = await ctx.numbers.get();
    const r = await resolveOne(ctx, entry, to);
    guardRecipient(ctx, r);
    const d = await ctx.outbox.create({
      numero: entry.apelido,
      instancia: entry.instancia,
      origem: "assistente",
      tipo: "arquivo",
      itens: [
        {
          para: r,
          formato: "arquivo",
          legenda: caption,
          midia: {
            origem: "arquivo",
            valor: path,
            tipo: mime.startsWith("video/") ? "video" : "image",
            mimetype: mime,
            nomeArquivo: name,
          },
          status: "pendente",
        },
      ],
    });
    return finishDraft(ctx, d);
  }

  defineTool(
    server,
    "gerar_imagem",
    {
      title: "Gerar imagem",
      description:
        "Gera uma imagem a partir de uma descrição, com os modelos de imagem do OpenRouter (padrão do servidor; veja listar_modelos_midia). " +
        "Com enviar_para, já prepara o envio pelo WhatsApp como rascunho.",
      input: {
        descricao: z
          .string()
          .min(3)
          .max(4000)
          .describe("O que a imagem deve mostrar. Seja específico: estilo, cores, texto."),
        proporcao: proporcao.default("1:1"),
        modelo: z.string().optional(),
        enviar_para: z.string().optional().describe('Nome, telefone, grupo ou "eu".'),
        legenda: z.string().max(1000).optional(),
      },
      annotations: WRITE_REMOTE,
    },
    async ({ descricao, proporcao: ar, modelo, enviar_para, legenda }) => {
      const p = ctx.providers.images;
      if (!p.enabled) throw new UserFacingError("Geração de imagem precisa de OPENROUTER_API_KEY.", "sem_openrouter");
      await ctx.usage.ensure("imagens", 1);
      const img = await p.generate(descricao, { model: modelo, aspectRatio: ar });
      await ctx.usage.add("imagens", 1);
      const name = `${shortId("img")}.${extFor(img.mimetype)}`;
      const path = await ctx.media.save("geradas", name, img.data);
      await ctx.audit.write({ acao: "gerar_imagem", detalhe: `${modelo ?? p.defaultModel} ${ar}` });
      const content: Content[] = [
        { type: "image", data: img.data.toString("base64"), mimeType: img.mimetype },
        { type: "text", text: `Imagem gerada com ${modelo ?? p.defaultModel} (${ar}). Arquivo: ${name}.` },
      ];
      if (enviar_para)
        content.push({ type: "text", text: await draftFor(enviar_para, path, img.mimetype, name, legenda) });
      return { content };
    },
  );

  defineTool(
    server,
    "gerar_video",
    {
      title: "Gerar vídeo",
      description:
        "Gera um vídeo curto a partir de uma descrição (API de vídeo do OpenRouter). Leva de 1 a alguns minutos: se não terminar a tempo, " +
        'devolve o id do trabalho; chame de novo com job_id para buscar. Com enviar_para (ex.: "eu"), prepara o envio pelo WhatsApp como rascunho.',
      input: {
        descricao: z.string().min(3).max(4000).optional(),
        duracao_segundos: z.number().int().min(2).max(20).default(5),
        proporcao: proporcao.default("9:16"),
        modelo: z.string().optional(),
        job_id: z.string().optional().describe("Para continuar um vídeo que ainda estava sendo gerado."),
        enviar_para: z.string().optional(),
        legenda: z.string().max(1000).optional(),
      },
      annotations: WRITE_REMOTE,
    },
    async ({ descricao, duracao_segundos, proporcao: ar, modelo, job_id, enviar_para, legenda }) => {
      const p = ctx.providers.video;
      if (!p.enabled) throw new UserFacingError("Geração de vídeo precisa de OPENROUTER_API_KEY.", "sem_openrouter");
      let jobId = job_id;
      if (!jobId) {
        if (!descricao) throw new UserFacingError("Passe a descrição do vídeo.", "sem_descricao");
        await ctx.usage.ensure("videos", 1);
        const job = await p.submit(descricao, { model: modelo, durationSec: duracao_segundos, aspectRatio: ar });
        await ctx.usage.add("videos", 1);
        jobId = job.id;
        await videos.update((d) => {
          d.videos.push({
            id: job.id,
            prompt: descricao,
            modelo: modelo ?? p.defaultModel,
            criadoEm: ctx.clock().toISOString(),
            status: job.status,
          });
        });
        await ctx.audit.write({
          acao: "gerar_video",
          detalhe: `${modelo ?? p.defaultModel} ${duracao_segundos}s ${ar}`,
        });
      } else {
        const known = (await videos.read()).videos.some((v) => v.id === jobId);
        if (!known) throw new UserFacingError("Não conheço esse job_id.", "video_inexistente");
      }
      const deadline = Date.now() + ctx.config.VIDEO_WAIT_SECONDS * 1000;
      let job = await p.poll(jobId);
      while ((job.status === "pending" || job.status === "in_progress") && Date.now() < deadline) {
        await wait(5000);
        job = await p.poll(jobId);
      }
      await videos.update((d) => {
        const v = d.videos.find((x) => x.id === jobId);
        if (v) v.status = job.status;
      });
      if (job.status === "pending" || job.status === "in_progress") {
        return `O vídeo ainda está sendo gerado${job.progress ? ` (${Math.round(job.progress)}%)` : ""}. Chame gerar_video de novo com job_id "${jobId}" daqui a pouco.`;
      }
      if (job.status !== "completed")
        throw new UserFacingError(
          `O vídeo não saiu (${job.status}${job.error ? `: ${job.error}` : ""}).`,
          "video_falhou",
        );
      const file = await p.download(jobId);
      const name = `${shortId("vid")}.${extFor(file.mimetype) === "bin" ? "mp4" : extFor(file.mimetype)}`;
      const path = await ctx.media.save("geradas", name, file.data);
      await videos.update((d) => {
        const v = d.videos.find((x) => x.id === jobId);
        if (v) v.arquivo = path;
      });
      let out = `Vídeo pronto (${Math.round(file.data.length / 1024)} KB): ${name}.`;
      if (enviar_para) out += `\n\n${await draftFor(enviar_para, path, file.mimetype, name, legenda)}`;
      else out += ' Para receber no seu WhatsApp, chame de novo com job_id e enviar_para: "eu".';
      return out;
    },
  );

  defineTool(
    server,
    "listar_modelos_midia",
    {
      title: "Modelos de imagem e vídeo",
      description: "Mostra os modelos de imagem, vídeo e texto sugeridos e os que estão em uso por padrão.",
      input: {},
      annotations: READ_LOCAL,
    },
    async () => {
      const fmt = (list: readonly { id: string; nota: string }[]) => list.map((m) => `• ${m.id}: ${m.nota}`).join("\n");
      return [
        `Em uso: imagem ${ctx.config.IMAGE_MODEL} · vídeo ${ctx.config.VIDEO_MODEL} · atendente ${ctx.config.ATTENDANT_MODEL}`,
        ctx.providers.images.enabled ? "" : "(falta OPENROUTER_API_KEY para gerar)",
        `\nImagem:\n${fmt(SUGGESTED_MODELS.imagem)}`,
        `\nVídeo:\n${fmt(SUGGESTED_MODELS.video)}`,
        `\nTexto (atendente):\n${fmt(SUGGESTED_MODELS.texto)}`,
        "\nQualquer modelo do OpenRouter com saída de imagem ou vídeo funciona: passe o id em modelo.",
      ]
        .filter(Boolean)
        .join("\n");
    },
  );
}
