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

/** Jeito de falar, aprovado por quem é dono da voz. Cada provedor usa o que entende. */
export interface VoiceTuning {
  /** 0 = mais solta, 1 = mais estável. */
  estabilidade: number;
  semelhanca: number;
  estilo: number;
  /** 1 = ritmo normal. */
  velocidade: number;
}

export interface CloneOptions {
  /** Limpa ruído de fundo. Em gravação já limpa isso piora a voz, então só liga quando precisa. */
  limparRuido?: boolean;
}

export interface TtsProvider {
  readonly name: string;
  readonly enabled: boolean;
  readonly supportsClone: boolean;
  readonly defaultVoice?: string;
  synthesize(text: string, voiceId?: string, tuning?: VoiceTuning): Promise<{ audio: Buffer; mimetype: string }>;
  listVoices(): Promise<Voice[]>;
  cloneVoice(name: string, files: AudioFile[], description?: string, options?: CloneOptions): Promise<CloneResult>;
  /** Apaga uma voz clonada (libera a vaga na conta). Opcional. */
  deleteVoice?(voiceId: string): Promise<void>;
  /** Caracteres que ainda restam na conta do provedor. Opcional. */
  remainingChars?(): Promise<number | undefined>;
}

export interface SttProvider {
  readonly name: string;
  readonly enabled: boolean;
  transcribe(file: AudioFile): Promise<string>;
}
