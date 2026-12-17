import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AppContext } from "../context.js";
import { ref } from "../services/numbers.js";
import { defineTool, READ, WRITE_LOCAL, WRITE_REMOTE } from "./helpers.js";
import { UserFacingError } from "../errors.js";
import { toJid } from "../domain/phone.js";
import { extFor } from "../services/media.js";
import { safeFetch } from "../services/safe-fetch.js";
import type { AudioFile, CloneResult, Voice } from "../providers/voice/types.js";

const MIN_SECONDS = 30;
const MAX_FILES = 25;

/**
 * Vozes que este usuário pode usar. No modo hospedado todos dividem a mesma conta do provedor, então
 * o clone de um cliente nunca pode aparecer (nem ser usado) para outro.
 */
export async function allowedVoices(ctx: AppContext): Promise<Voice[]> {
  const voices = await ctx.providers.tts.listVoices();
  if (ctx.tenantId === "local") return voices;
  const own = await ctx.voice.get();
  return voices.filter((v) => !v.cloned || (own.clonada && v.id === own.vozId));
}

/** Recusa o id de uma voz que não é deste usuário. */
export async function assertVoiceAllowed(ctx: AppContext, id: string): Promise<void> {
  if (ctx.tenantId === "local" || id === (await ctx.voice.current())) return;
  const voices = await allowedVoices(ctx).catch(() => []);
  if (!voices.some((v) => v.id === id))
    throw new UserFacingError(`Não achei a voz ${id}. Veja listar_vozes.`, "voz_inexistente");
}

export function registerVoiceTools(server: McpServer, ctx: AppContext): void {
  defineTool(
    server,
    "listar_vozes",
    {
      title: "Listar vozes",
      description:
        "Lista as vozes disponíveis para os áudios (inclui a sua voz clonada, se houver) e mostra a voz em uso.",
      input: {},
      annotations: READ,
    },
    async () => {
      const tts = ctx.providers.tts;
      if (!tts.enabled)
        return "Áudio desligado. Configure TTS_PROVIDER: openai (Kokoro, grátis), fish (grátis com conta) ou elevenlabs.";
      const current = await ctx.voice.current();
      const voices = await allowedVoices(ctx);
      const lines = voices
        .slice(0, 60)
        .map(
          (v) =>
            `${v.id === current ? "★" : "•"} ${v.name}${v.cloned ? " (clonada)" : ""} · id ${v.id}${v.description ? ` · ${v.description}` : ""}`,
        );
      return `Provedor: ${tts.name}. Voz em uso: ${current ?? "nenhuma"}.\n${lines.join("\n") || "(o provedor não listou vozes)"}\n\nPara trocar: escolher_voz.`;
    },
  );

  defineTool(
    server,
    "escolher_voz",
    {
      title: "Escolher voz",
      description: "Define a voz padrão dos áudios.",
      input: { voz_id: z.string().min(1), nome: z.string().optional() },
      annotations: WRITE_LOCAL,
    },
    async ({ voz_id, nome }) => {
      await assertVoiceAllowed(ctx, voz_id);
      const voices = await allowedVoices(ctx).catch(() => []);
      const found = voices.find((v) => v.id === voz_id);
      if (voices.length && !found)
        throw new UserFacingError(`Não achei a voz ${voz_id}. Veja listar_vozes.`, "voz_inexistente");
      const prev = await ctx.voice.get();
      await ctx.voice.set({
        ...prev,
        vozId: voz_id,
        nome: nome ?? found?.name,
        clonada: found?.cloned ?? false,
        ajustes: prev.vozId === voz_id ? prev.ajustes : undefined,
      });
      return `Pronto: os próximos áudios saem com a voz ${nome ?? found?.name ?? voz_id}.`;
    },
  );

  defineTool(
    server,
    "clonar_minha_voz",
    {
      title: "Clonar minha voz",
      description:
        "Cria uma cópia da SUA voz (ElevenLabs) para os áudios saírem com ela. Exige consentimento explícito. " +
        'As amostras vêm só de áudios que você mandou para você mesmo no WhatsApp (origem "meus_audios", 1 a 3 minutos no total) ' +
        "ou de um arquivo seu (url/base64). Nunca clone a voz de outra pessoa: áudios de contatos são recusados.",
      input: {
        consentimento: z
          .boolean()
          .describe("true somente se o usuário confirmou que a voz é dele e autoriza a clonagem."),
        origem: z.enum(["meus_audios", "url", "base64"]).default("meus_audios"),
        url: z.string().url().optional(),
        base64: z.string().optional(),
        mimetype: z.string().default("audio/mpeg"),
        nome: z.string().min(1).max(60).optional().describe("Nome da voz."),
        maximo_audios: z.number().int().min(1).max(MAX_FILES).default(12),
      },
      annotations: WRITE_REMOTE,
    },
    async ({ consentimento, origem, url, base64, mimetype, nome, maximo_audios }) => {
      if (consentimento !== true) {
        throw new UserFacingError(
          "Para clonar, preciso que o usuário confirme com todas as letras que a voz é dele e que autoriza a clonagem. Pergunte e chame de novo com consentimento: true.",
          "sem_consentimento",
        );
      }
      const tts = ctx.providers.tts;
      if (!tts.supportsClone)
        throw new UserFacingError("Clonagem de voz precisa da ElevenLabs (TTS_PROVIDER=elevenlabs).", "sem_clonagem");
      const files: AudioFile[] = [];
      let seconds = 0;
      if (origem === "meus_audios") {
        const entry = await ctx.numbers.get();
        const owner = ctx.numbers.owner(entry);
        if (!owner) throw new UserFacingError("Não sei qual é o seu número. Defina OWNER_PHONE.", "sem_dono");
        const msgs = await ctx.providers.wa.getMessages(ref(entry), toJid(owner), 200);
        const mine = msgs
          .filter((m) => m.kind === "audio" && m.fromMe && m.chatJid === toJid(owner))
          .slice(-maximo_audios);
        // Só entram áudios enviados por você na conversa com o seu próprio número: nunca de um contato.
        if (!mine.length) {
          throw new UserFacingError(
            "Não achei áudios seus na conversa com você mesmo. Abra o WhatsApp, entre na conversa com o seu próprio número e grave de 3 a 6 áudios (1 a 3 minutos no total), lendo um texto em voz natural, num lugar silencioso. Depois chame de novo.",
            "sem_amostras",
          );
        }
        for (const m of mine) {
          const media = await ctx.providers.wa.downloadMedia(ref(entry), m.id, m.chatJid);
          files.push({
            data: Buffer.from(media.base64, "base64"),
            mimetype: media.mimetype,
            filename: `amostra-${files.length + 1}.${extFor(media.mimetype)}`,
          });
          seconds += m.seconds ?? 0;
        }
        if (seconds && seconds < MIN_SECONDS) {
          throw new UserFacingError(
            `Só achei ${seconds}s de áudio. Grave mais alguns (o ideal é 1 a 3 minutos no total) e chame de novo.`,
            "amostra_curta",
          );
        }
      } else if (origem === "url") {
        if (!url) throw new UserFacingError("Passe a url do arquivo de áudio.", "sem_url");
        const doc = await safeFetch(url, 25_000_000, 60_000);
        files.push({
          data: doc.data,
          mimetype: doc.contentType.split(";")[0] || mimetype,
          filename: `amostra.${extFor(doc.contentType)}`,
        });
      } else {
        if (!base64) throw new UserFacingError("Passe o áudio em base64.", "sem_audio");
        const data = Buffer.from(base64.replace(/^data:[^;]+;base64,/, ""), "base64");
        if (data.length > 25_000_000) throw new UserFacingError("Arquivo grande demais (limite de 25 MB).", "grande");
        files.push({ data, mimetype, filename: `amostra.${extFor(mimetype)}` });
      }
      const name = nome ?? `Voz de ${ctx.tenantName ?? ctx.config.OWNER_NAME}`.slice(0, 60);
      // No modo hospedado a conta de voz é nossa: vale o mesmo teto de criações do painel.
      const hosted = ctx.tenantId !== "local";
      if (hosted) await ctx.voice.reserveCreation();
      let r: CloneResult;
      try {
        r = await tts.cloneVoice(name, files, "Voz do próprio dono, clonada com consentimento via whatsapp-voice-mcp.");
      } catch (err) {
        if (hosted) await ctx.voice.refund("criacao");
        throw err;
      }
      const now = ctx.clock().toISOString();
      await ctx.voice.set({ vozId: r.voiceId, nome: name, clonada: true, consentimentoEm: now });
      await ctx.audit.write({
        acao: "clonar_voz",
        status: r.requiresVerification ? "precisa_verificacao" : "ok",
        detalhe: `${files.length} amostra(s), origem ${origem}`,
      });
      return (
        `Voz clonada: "${name}" (id ${r.voiceId}), a partir de ${files.length} amostra(s)${seconds ? ` (~${seconds}s)` : ""}. Os próximos áudios saem com ela.` +
        (r.requiresVerification
          ? "\nA ElevenLabs pediu verificação desta voz: confira o e-mail ou o painel da ElevenLabs antes de usar."
          : "")
      );
    },
  );
}
