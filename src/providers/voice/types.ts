export interface Voice {
  id: string;
  name: string;
  description?: string;
  cloned?: boolean;
}

export interface AudioFile {
  data: Buffer;
  mimetype: string;
  filename: string;
}

export interface CloneResult {
  voiceId: string;
  requiresVerification: boolean;
}

export interface TtsProvider {
  readonly name: string;
  readonly enabled: boolean;
  readonly supportsClone: boolean;
  readonly defaultVoice?: string;
  synthesize(text: string, voiceId?: string): Promise<{ audio: Buffer; mimetype: string }>;
  listVoices(): Promise<Voice[]>;
  cloneVoice(name: string, files: AudioFile[], description?: string): Promise<CloneResult>;
  /** Apaga uma voz clonada (libera a vaga na conta). Opcional. */
  deleteVoice?(voiceId: string): Promise<void>;
}

export interface SttProvider {
  readonly name: string;
  readonly enabled: boolean;
  transcribe(file: AudioFile): Promise<string>;
}
