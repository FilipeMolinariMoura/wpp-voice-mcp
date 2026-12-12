import { request, requestJson } from "../../http-client.js";
import type { AudioFile, CloneResult, SttProvider, TtsProvider, Voice } from "./types.js";

/** Vozes portuguesas do Kokoro (Apache-2.0): grátis, rodando na sua máquina. */
export const KOKORO_PT_VOICES: Voice[] = [
  { id: "pf_dora", name: "Dora", description: "feminina, português" },
  { id: "pm_alex", name: "Alex", description: "masculina, português" },
  { id: "pm_santa", name: "Santa", description: "masculina, português" },
];

/** Qualquer servidor compatível com /v1/audio/speech (Kokoro-FastAPI, Piper com adaptador, etc.). */
export class OpenAiCompatibleTts implements TtsProvider {
  readonly name = "openai";
  readonly enabled = true;
  readonly supportsClone = false;
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string,
    readonly defaultVoice: string,
  ) {}

  async synthesize(text: string, voiceId?: string): Promise<{ audio: Buffer; mimetype: string }> {
    const res = await request("Servidor de voz", `${this.baseUrl.replace(/\/+$/, "")}/audio/speech`, {
      method: "POST",
      headers: { authorization: `Bearer ${this.apiKey}` },
      json: { model: this.model, input: text, voice: voiceId ?? this.defaultVoice, response_format: "mp3" },
      timeoutMs: 120_000,
      retries: 1,
    });
    return { audio: Buffer.from(await res.arrayBuffer()), mimetype: "audio/mpeg" };
  }

  async listVoices(): Promise<Voice[]> {
    try {
      const r = await requestJson<{ voices?: string[] }>(
        "Servidor de voz",
        `${this.baseUrl.replace(/\/+$/, "")}/audio/voices`,
        {
          headers: { authorization: `Bearer ${this.apiKey}` },
          retries: 0,
          timeoutMs: 5000,
        },
      );
      const pt = (r.voices ?? []).filter((v) => /^p[fm]_/.test(v));
      if (pt.length) return pt.map((id) => KOKORO_PT_VOICES.find((v) => v.id === id) ?? { id, name: id });
    } catch {
      // servidor sem a rota de vozes: fica a lista conhecida
    }
    return KOKORO_PT_VOICES;
  }

  async cloneVoice(): Promise<CloneResult> {
    throw new Error("Este servidor de voz não clona vozes. Para voz clonada, use TTS_PROVIDER=elevenlabs.");
  }
}

/** /v1/audio/transcriptions (faster-whisper-server, Speaches e afins). */
export class OpenAiCompatibleStt implements SttProvider {
  readonly name = "openai";
  readonly enabled = true;
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string,
    private readonly language: string,
  ) {}

  async transcribe(file: AudioFile): Promise<string> {
    const form = new FormData();
    form.append("model", this.model);
    if (this.language) form.append("language", this.language);
    form.append("file", new Blob([new Uint8Array(file.data)], { type: file.mimetype }), file.filename);
    const r = await requestJson<{ text?: string }>(
      "Transcrição",
      `${this.baseUrl.replace(/\/+$/, "")}/audio/transcriptions`,
      {
        method: "POST",
        headers: { authorization: `Bearer ${this.apiKey}` },
        body: form,
        timeoutMs: 300_000,
        retries: 1,
      },
    );
    return (r.text ?? "").trim();
  }
}
