import { request } from "../../http-client.js";
import type { CloneResult, TtsProvider, Voice } from "./types.js";

/** Fish Audio: tem plano gratuito (modelo s2.1-pro-free). Clonagem pela API não implementada aqui. */
export class FishTts implements TtsProvider {
  readonly name = "fish";
  readonly enabled = true;
  readonly supportsClone = false;
  constructor(
    private readonly apiKey: string,
    readonly defaultVoice: string | undefined,
    private readonly model: string,
  ) {}

  async synthesize(text: string, voiceId?: string): Promise<{ audio: Buffer; mimetype: string }> {
    const body: Record<string, unknown> = { text, format: "mp3", mp3_bitrate: 192, normalize: true, latency: "normal" };
    const ref = voiceId ?? this.defaultVoice;
    if (ref) body.reference_id = ref;
    const res = await request("Fish Audio", "https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: { authorization: `Bearer ${this.apiKey}`, model: this.model },
      json: body,
      timeoutMs: 90_000,
      retries: 1,
    });
    return { audio: Buffer.from(await res.arrayBuffer()), mimetype: "audio/mpeg" };
  }

  async listVoices(): Promise<Voice[]> {
    return this.defaultVoice ? [{ id: this.defaultVoice, name: "Voz configurada (FISH_VOICE_ID)" }] : [];
  }

  async cloneVoice(): Promise<CloneResult> {
    throw new Error("Clonagem de voz por aqui só com a ElevenLabs (TTS_PROVIDER=elevenlabs).");
  }
}
