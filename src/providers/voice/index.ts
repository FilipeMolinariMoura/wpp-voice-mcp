import type { Config } from "../../config.js";
import { ElevenLabsStt, ElevenLabsTts } from "./elevenlabs.js";
import { FishTts } from "./fish.js";
import { NoStt, NoTts } from "./none.js";
import { OpenAiCompatibleStt, OpenAiCompatibleTts } from "./openai-compatible.js";
import type { SttProvider, TtsProvider } from "./types.js";

export function createTts(c: Config): TtsProvider {
  switch (c.TTS_PROVIDER) {
    case "elevenlabs":
      return new ElevenLabsTts(
        c.ELEVENLABS_API_KEY!,
        c.ELEVENLABS_VOICE_ID,
        c.ELEVENLABS_MODEL,
        c.ELEVENLABS_OUTPUT_FORMAT,
      );
    case "fish":
      return new FishTts(c.FISH_API_KEY!, c.FISH_VOICE_ID, c.FISH_MODEL);
    case "openai":
      return new OpenAiCompatibleTts(c.OPENAI_TTS_URL, c.OPENAI_TTS_API_KEY, c.OPENAI_TTS_MODEL, c.OPENAI_TTS_VOICE);
    default:
      return new NoTts();
  }
}

export function createStt(c: Config): SttProvider {
  switch (c.STT_PROVIDER) {
    case "elevenlabs":
      return new ElevenLabsStt(c.ELEVENLABS_API_KEY!, c.ELEVENLABS_STT_MODEL, c.STT_LANGUAGE);
    case "openai":
      return new OpenAiCompatibleStt(c.OPENAI_STT_URL, c.OPENAI_STT_API_KEY, c.OPENAI_STT_MODEL, c.STT_LANGUAGE);
    default:
      return new NoStt();
  }
}

export type * from "./types.js";
