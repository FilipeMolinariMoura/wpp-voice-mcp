export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmProvider {
  readonly enabled: boolean;
  chat(
    messages: ChatMessage[],
    opts?: { model?: string; maxTokens?: number; temperature?: number; json?: boolean },
  ): Promise<string>;
}

export interface GeneratedImage {
  data: Buffer;
  mimetype: string;
  cost?: number | null;
}

export interface ImageProvider {
  readonly enabled: boolean;
  readonly defaultModel: string;
  generate(prompt: string, opts?: { model?: string; aspectRatio?: string }): Promise<GeneratedImage>;
}

export type VideoJobStatus = "pending" | "in_progress" | "completed" | "failed" | "cancelled" | "expired";

export interface VideoJob {
  id: string;
  status: VideoJobStatus;
  progress?: number;
  error?: string;
  cost?: number | null;
}

export interface VideoProvider {
  readonly enabled: boolean;
  readonly defaultModel: string;
  submit(
    prompt: string,
    opts?: { model?: string; durationSec?: number; aspectRatio?: string; resolution?: string },
  ): Promise<VideoJob>;
  poll(jobId: string): Promise<VideoJob>;
  download(jobId: string): Promise<{ data: Buffer; mimetype: string }>;
}
