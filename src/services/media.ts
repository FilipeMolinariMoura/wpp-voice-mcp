import { mkdtemp, readdir, readFile, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type JsonStore, writeAtomic } from "../util/store.js";
import { mediaCode, parseMediaCode } from "../domain/media-code.js";
import { runBinary } from "../util/exec.js";
import { UserFacingError } from "../errors.js";
import type { InstanceRef, MediaPayload, WaMessage, WhatsAppProvider } from "../providers/whatsapp/types.js";
import type { SttProvider } from "../providers/voice/types.js";

export interface MediaRef {
  codigo: string;
  instancia: string;
  chatJid: string;
  idMensagem: string;
  tipo: WaMessage["kind"];
  mimetype?: string;
  nomeArquivo?: string;
  em: number;
  transcricao?: string;
}

interface MediaIndex {
  midias: Record<string, MediaRef>;
}

const EXT: Record<string, string> = {
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "application/pdf": "pdf",
};

export function extFor(mime?: string): string {
  if (!mime) return "bin";
  return EXT[mime.split(";")[0]!.trim()] ?? mime.split("/")[1]?.split(";")[0] ?? "bin";
}

/**
 * Mídias recebidas: cada uma ganha um código curto (#abc123) para o assistente
 * abrir depois. Transcrições ficam em cache para não pagar duas vezes.
 */
export class MediaService {
  constructor(
    private readonly store: JsonStore<MediaIndex>,
    private readonly wa: WhatsAppProvider,
    private readonly stt: SttProvider,
    private readonly dataDir: string,
  ) {}

  async register(instance: string, msg: WaMessage): Promise<string> {
    const codigo = mediaCode(instance, msg.id);
    await this.store.update((d) => {
      if (!d.midias[codigo]) {
        d.midias[codigo] = {
          codigo,
          instancia: instance,
          chatJid: msg.chatJid,
          idMensagem: msg.id,
          tipo: msg.kind,
          mimetype: msg.mimetype,
          nomeArquivo: msg.fileName,
          em: msg.timestamp,
        };
      }
      const keys = Object.keys(d.midias);
      if (keys.length > 3000) {
        keys
          .sort((a, b) => d.midias[a]!.em - d.midias[b]!.em)
          .slice(0, keys.length - 3000)
          .forEach((k) => delete d.midias[k]);
      }
    });
    return codigo;
  }

  async lookup(code: string): Promise<MediaRef> {
    const c = parseMediaCode(code);
    const found = c ? (await this.store.read()).midias[c] : undefined;
    if (!found)
      throw new UserFacingError(
        `Não achei a mídia ${code}. Abra a conversa de novo com ler_conversa.`,
        "midia_inexistente",
      );
    return found;
  }

  async download(inst: InstanceRef, r: MediaRef): Promise<MediaPayload> {
    return this.wa.downloadMedia(inst, r.idMensagem, r.chatJid);
  }

  /** Transcreve um áudio (com cache por código). */
  async transcribe(inst: InstanceRef, r: MediaRef): Promise<string> {
    if (r.transcricao) return r.transcricao;
    if (!this.stt.enabled) throw new UserFacingError("Transcrição desligada. Configure STT_PROVIDER.", "sem_stt");
    const media = await this.download(inst, r);
    const text = await this.stt.transcribe({
      data: Buffer.from(media.base64, "base64"),
      mimetype: media.mimetype,
      filename: `audio.${extFor(media.mimetype)}`,
    });
    await this.store.update((d) => {
      const ref = d.midias[r.codigo];
      if (ref) ref.transcricao = text;
    });
    return text;
  }

  async transcribeBuffer(data: Buffer, mimetype: string): Promise<string> {
    if (!this.stt.enabled) throw new UserFacingError("Transcrição desligada. Configure STT_PROVIDER.", "sem_stt");
    return this.stt.transcribe({ data, mimetype, filename: `audio.${extFor(mimetype)}` });
  }

  /** Salva um arquivo dentro de DATA_DIR e devolve o caminho relativo. */
  async save(subdir: string, name: string, data: Buffer): Promise<string> {
    const rel = join("midia", subdir, name);
    await mkdir(join(this.dataDir, "midia", subdir), { recursive: true });
    await writeAtomic(join(this.dataDir, rel), data);
    return rel;
  }
}

/** Texto de um PDF com o pdftotext (poppler-utils), que já vem na imagem Docker. */
export async function pdfToText(data: Buffer, maxChars = 60_000): Promise<string> {
  const out = await runBinary("pdftotext", ["-layout", "-enc", "UTF-8", "-", "-"], data, 60_000);
  return out
    .toString("utf8")
    .replace(/\f/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim()
    .slice(0, maxChars);
}

/** Vídeo: tira alguns quadros (JPEG) e a faixa de áudio (MP3) com o ffmpeg. */
export async function videoFramesAndAudio(
  data: Buffer,
  frames = 4,
): Promise<{ frames: Buffer[]; audio: Buffer | null }> {
  const dir = await mkdtemp(join(tmpdir(), "wvm-video-"));
  try {
    const input = join(dir, "in.mp4");
    await writeFile(input, data);
    const probe = await runBinary("ffprobe", [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "csv=p=0",
      input,
    ]).catch(() => Buffer.from("0"));
    const duration = Math.max(1, Number(probe.toString().trim()) || 1);
    const fps = Math.max(0.05, frames / duration);
    await runBinary("ffmpeg", [
      "-y",
      "-i",
      input,
      "-vf",
      `fps=${fps.toFixed(3)},scale=640:-2`,
      "-frames:v",
      String(frames),
      "-q:v",
      "4",
      join(dir, "f%02d.jpg"),
    ]);
    const names = (await readdir(dir)).filter((n) => n.startsWith("f") && n.endsWith(".jpg")).sort();
    const out = await Promise.all(names.map((n) => readFile(join(dir, n))));
    let audio: Buffer | null = null;
    try {
      await runBinary("ffmpeg", [
        "-y",
        "-i",
        input,
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-b:a",
        "48k",
        join(dir, "a.mp3"),
      ]);
      audio = await readFile(join(dir, "a.mp3"));
    } catch {
      audio = null; // vídeo sem som
    }
    return { frames: out, audio };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
