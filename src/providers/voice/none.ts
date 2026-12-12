import type { CloneResult, SttProvider, TtsProvider, Voice } from "./types.js";

export class NoTts implements TtsProvider {
  readonly name = "none";
  readonly enabled = false;
  readonly supportsClone = false;
  readonly defaultVoice = undefined;
  async synthesize(): Promise<{ audio: Buffer; mimetype: string }> {
    throw new Error("Áudio desligado. Configure TTS_PROVIDER (kokoro grátis, fish ou elevenlabs).");
  }
  async listVoices(): Promise<Voice[]> {
    return [];
  }
  async cloneVoice(): Promise<CloneResult> {
    throw new Error("Clonagem de voz pede TTS_PROVIDER=elevenlabs.");
  }
}

export class NoStt implements SttProvider {
  readonly name = "none";
  readonly enabled = false;
  async transcribe(): Promise<string> {
    throw new Error("Transcrição desligada. Configure STT_PROVIDER (whisper grátis ou elevenlabs).");
  }
}
