import { request, requestJson } from "../../http-client.js";
import type {
  ChatMessage,
  GeneratedImage,
  ImageProvider,
  LlmProvider,
  VideoJob,
  VideoJobStatus,
  VideoProvider,
} from "./types.js";

/**
 * OpenRouter: um único cadastro para LLM (atendente), imagens e vídeos.
 * Conferido na documentação (dez/2026):
 *  - POST /chat/completions (padrão OpenAI)
 *  - POST /images  -> { data: [{ b64_json | url, media_type }], usage: { cost } }
 *  - POST /videos  -> 202 { id, polling_url, status }; GET /videos/{id}; GET /videos/{id}/content?index=0
 */
export interface OpenRouterOptions {
  apiKey?: string;
  baseUrl: string;
  appUrl?: string;
  appName?: string;
  chatModel: string;
  imageModel: string;
  videoModel: string;
}

export class OpenRouterClient implements LlmProvider {
  readonly enabled: boolean;
  constructor(private readonly o: OpenRouterOptions) {
    this.enabled = Boolean(o.apiKey);
  }

  /** Visão de "provedor de imagem" deste cliente. */
  asImageProvider(): ImageProvider {
    return {
      enabled: this.enabled,
      defaultModel: this.o.imageModel,
      generate: (p, opts) => this.generateImage(p, opts),
    };
  }

  /** Visão de "provedor de vídeo" deste cliente. */
  asVideoProvider(): VideoProvider {
    return {
      enabled: this.enabled,
      defaultModel: this.o.videoModel,
      submit: (p, opts) => this.submitVideo(p, opts),
      poll: (id) => this.pollVideo(id),
      download: (id) => this.downloadVideo(id),
    };
  }

  private headers(): Record<string, string> {
    if (!this.o.apiKey) throw new Error("Defina OPENROUTER_API_KEY para usar o atendente e a geração de mídia.");
    const h: Record<string, string> = { authorization: `Bearer ${this.o.apiKey}` };
    if (this.o.appUrl) h["HTTP-Referer"] = this.o.appUrl;
    if (this.o.appName) h["X-Title"] = this.o.appName;
    return h;
  }

  private url(path: string): string {
    return `${this.o.baseUrl.replace(/\/+$/, "")}${path}`;
  }

  async chat(
    messages: ChatMessage[],
    opts: { model?: string; maxTokens?: number; temperature?: number; json?: boolean } = {},
  ): Promise<string> {
    const body: Record<string, unknown> = {
      model: opts.model ?? this.o.chatModel,
      messages,
      max_tokens: opts.maxTokens ?? 600,
      temperature: opts.temperature ?? 0.5,
    };
    if (opts.json) body.response_format = { type: "json_object" };
    const r = await requestJson<{ choices?: { message?: { content?: string } }[] }>(
      "OpenRouter",
      this.url("/chat/completions"),
      {
        method: "POST",
        headers: this.headers(),
        json: body,
        timeoutMs: 60_000,
        retries: 1,
      },
    );
    const text = r.choices?.[0]?.message?.content;
    if (typeof text !== "string") throw new Error("O modelo não devolveu texto.");
    return text.trim();
  }

  async generateImage(prompt: string, opts: { model?: string; aspectRatio?: string } = {}): Promise<GeneratedImage> {
    const body: Record<string, unknown> = { model: opts.model ?? this.o.imageModel, prompt, n: 1 };
    if (opts.aspectRatio) body.aspect_ratio = opts.aspectRatio;
    const r = await requestJson<{
      data?: { b64_json?: string; url?: string; media_type?: string }[];
      usage?: { cost?: number | null };
    }>("OpenRouter", this.url("/images"), {
      method: "POST",
      headers: this.headers(),
      json: body,
      timeoutMs: 180_000,
      retries: 0,
    });
    const item = r.data?.[0];
    if (item?.b64_json) {
      return {
        data: Buffer.from(item.b64_json, "base64"),
        mimetype: item.media_type ?? "image/png",
        cost: r.usage?.cost,
      };
    }
    if (item?.url) {
      const res = await request("OpenRouter", item.url, { timeoutMs: 60_000 });
      return {
        data: Buffer.from(await res.arrayBuffer()),
        mimetype: item.media_type ?? res.headers.get("content-type") ?? "image/png",
        cost: r.usage?.cost,
      };
    }
    throw new Error("O modelo de imagem não devolveu nenhuma imagem.");
  }

  async submitVideo(
    prompt: string,
    opts: { model?: string; durationSec?: number; aspectRatio?: string; resolution?: string } = {},
  ): Promise<VideoJob> {
    const body: Record<string, unknown> = { model: opts.model ?? this.o.videoModel, prompt };
    if (opts.durationSec) body.duration = opts.durationSec;
    if (opts.aspectRatio) body.aspect_ratio = opts.aspectRatio;
    body.resolution = opts.resolution ?? "720p";
    const r = await requestJson<RawJob>("OpenRouter", this.url("/videos"), {
      method: "POST",
      headers: this.headers(),
      json: body,
      timeoutMs: 60_000,
      retries: 0,
    });
    return toJob(r);
  }

  async pollVideo(jobId: string): Promise<VideoJob> {
    const r = await requestJson<RawJob>("OpenRouter", this.url(`/videos/${encodeURIComponent(jobId)}`), {
      headers: this.headers(),
      timeoutMs: 30_000,
    });
    return toJob(r);
  }

  async downloadVideo(jobId: string): Promise<{ data: Buffer; mimetype: string }> {
    const res = await request("OpenRouter", this.url(`/videos/${encodeURIComponent(jobId)}/content?index=0`), {
      headers: this.headers(),
      timeoutMs: 180_000,
    });
    return { data: Buffer.from(await res.arrayBuffer()), mimetype: res.headers.get("content-type") ?? "video/mp4" };
  }
}

interface RawJob {
  id?: string;
  status?: string;
  progress?: number;
  error?: string | { message?: string };
  usage?: { cost?: number | null };
}

function toJob(r: RawJob): VideoJob {
  if (!r.id) throw new Error("O OpenRouter não devolveu o id do vídeo.");
  const err = typeof r.error === "string" ? r.error : r.error?.message;
  return {
    id: r.id,
    status: (r.status as VideoJobStatus) ?? "pending",
    progress: r.progress,
    error: err,
    cost: r.usage?.cost,
  };
}

/** Modelos sugeridos (conferidos nas páginas do OpenRouter em dez/2026). */
export const SUGGESTED_MODELS = {
  texto: [
    { id: "google/gemini-3.6-flash", nota: "padrão do atendente: rápido e barato, 1M de contexto" },
    { id: "google/gemini-3-flash-preview", nota: "alternativa mais barata" },
  ],
  imagem: [
    { id: "bytedance-seed/seedream-4.5", nota: "padrão: US$ 0,04 por imagem" },
    {
      id: "openai/gpt-image-2",
      nota: "ótimo com texto na imagem; cobrado por token; aposentadoria anunciada para 10/02/2027",
    },
    { id: "black-forest-labs/flux.2-pro", nota: "fotorrealismo (citado na documentação, preço não conferido)" },
    {
      id: "google/gemini-2.5-flash-image",
      nota: "edição rápida (citado na documentação, disponibilidade não conferida)",
    },
  ],
  video: [
    { id: "bytedance/seedance-2.0", nota: "padrão: a partir de ~US$ 0,07 a 0,15 por segundo" },
    { id: "google/veo-3.1", nota: "qualidade topo, com áudio: ~US$ 0,40 por segundo" },
    { id: "minimax/hailuo-3", nota: "citado na documentação de vídeo (preço não conferido)" },
    { id: "alibaba/wan-2.7", nota: "citado na documentação de vídeo (preço não conferido)" },
  ],
} as const;
