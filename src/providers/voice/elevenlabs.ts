import { request, requestJson } from "../../http-client.js";
import type { AudioFile, CloneOptions, CloneResult, SttProvider, TtsProvider, Voice, VoiceTuning } from "./types.js";

const BASE = "https://api.elevenlabs.io/v1";

/** ElevenLabs: voz em alta qualidade, clonagem instantânea (IVC) e transcrição (Scribe). */
export class ElevenLabsTts implements TtsProvider {
  readonly name = "elevenlabs";
  readonly enabled = true;
  readonly supportsClone = true;
  constructor(
    private readonly apiKey: string,
    readonly defaultVoice: string | undefined,
    private readonly model: string,
    private readonly outputFormat = "mp3_44100_128",
  ) {}

  async synthesize(text: string, voiceId?: string, tuning?: VoiceTuning): Promise<{ audio: Buffer; mimetype: string }> {
    const voice = voiceId ?? this.defaultVoice;
    if (!voice) throw new Error("Nenhuma voz escolhida. Use listar_vozes e escolher_voz, ou clone a sua.");
    const res = await request(
      "ElevenLabs",
      `${BASE}/text-to-speech/${encodeURIComponent(voice)}?output_format=${this.outputFormat}`,
      {
        method: "POST",
        headers: { "xi-api-key": this.apiKey, accept: "audio/mpeg" },
        json: {
          text,
          model_id: this.model,
          voice_settings: tuning
            ? {
                stability: tuning.estabilidade,
                similarity_boost: tuning.semelhanca,
                style: tuning.estilo,
                speed: tuning.velocidade,
              }
            : { stability: 0.45, similarity_boost: 0.8, style: 0.15 },
        },
        timeoutMs: 90_000,
        retries: 1,
      },
    );
    return { audio: Buffer.from(await res.arrayBuffer()), mimetype: "audio/mpeg" };
  }

  async listVoices(): Promise<Voice[]> {
    const r = await requestJson<{
      voices?: { voice_id: string; name: string; category?: string; labels?: Record<string, string> }[];
    }>("ElevenLabs", `${BASE}/voices`, { headers: { "xi-api-key": this.apiKey } });
    return (r.voices ?? []).map((v) => ({
      id: v.voice_id,
      name: v.name,
      cloned: v.category === "cloned" || v.category === "professional",
      description: [v.category, v.labels?.accent, v.labels?.gender].filter(Boolean).join(", "),
    }));
  }

  async cloneVoice(
    name: string,
    files: AudioFile[],
    description?: string,
    options: CloneOptions = {},
  ): Promise<CloneResult> {
    const form = new FormData();
    form.append("name", name);
    if (description) form.append("description", description);
    form.append("remove_background_noise", String(options.limparRuido ?? true));
    for (const f of files) form.append("files", new Blob([new Uint8Array(f.data)], { type: f.mimetype }), f.filename);
    const r = await requestJson<{ voice_id?: string; requires_verification?: boolean }>(
      "ElevenLabs",
      `${BASE}/voices/add`,
      {
        method: "POST",
        headers: { "xi-api-key": this.apiKey },
        body: form,
        timeoutMs: 180_000,
        retries: 0,
      },
    );
    if (!r.voice_id) throw new Error("A ElevenLabs não devolveu o id da voz.");
    return { voiceId: r.voice_id, requiresVerification: r.requires_verification === true };
  }

  async remainingChars(): Promise<number | undefined> {
    const r = await requestJson<{ character_count?: number; character_limit?: number }>(
      "ElevenLabs",
      `${BASE}/user/subscription`,
      { headers: { "xi-api-key": this.apiKey }, retries: 0 },
    );
    if (typeof r.character_count !== "number" || typeof r.character_limit !== "number") return undefined;
    return Math.max(0, r.character_limit - r.character_count);
  }

  async deleteVoice(voiceId: string): Promise<void> {
    await request("ElevenLabs", `${BASE}/voices/${encodeURIComponent(voiceId)}`, {
      method: "DELETE",
      headers: { "xi-api-key": this.apiKey },
      retries: 0,
    });
  }
}

export class ElevenLabsStt implements SttProvider {
  readonly name = "elevenlabs";
  readonly enabled = true;
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly language: string,
  ) {}

  async transcribe(file: AudioFile): Promise<string> {
    const form = new FormData();
    form.append("model_id", this.model);
    if (this.language) form.append("language_code", this.language);
    form.append("file", new Blob([new Uint8Array(file.data)], { type: file.mimetype }), file.filename);
    const r = await requestJson<{ text?: string }>("ElevenLabs", `${BASE}/speech-to-text`, {
      method: "POST",
      headers: { "xi-api-key": this.apiKey },
      body: form,
      timeoutMs: 180_000,
      retries: 1,
    });
    return (r.text ?? "").trim();
  }
}
