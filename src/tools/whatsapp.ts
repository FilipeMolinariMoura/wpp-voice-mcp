import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AppContext } from "../context.js";
import { ref } from "../services/numbers.js";
import { defineTool, READ, WRITE_REMOTE, type Content } from "./helpers.js";
import { candidates, resolveOne } from "./common.js";
import { describeRecipient, resolveRecipient } from "../domain/recipients.js";
import { formatPhone, isGroupJid, normalizePhone } from "../domain/phone.js";
import { formatTime, formatDateTime } from "../util/time.js";
import { truncate } from "../util/text.js";
import { UserFacingError } from "../errors.js";
import { pdfToText, videoFramesAndAudio } from "../services/media.js";
import type { WaMessage } from "../providers/whatsapp/types.js";

const numero = z.string().optional().describe("Apelido do número (quando há mais de um). Padrão: o primeiro.");

const KIND_LABEL: Record<WaMessage["kind"], string> = {
  texto: "texto",
  audio: "áudio",
  imagem: "foto",
  video: "vídeo",
  documento: "documento",
  figurinha: "figurinha",
  localizacao: "localização",
  contato: "contato",
  reacao: "reação",
  outro: "mensagem",
};

const MAX_INLINE_IMAGE = 1_500_000;

export function registerWhatsAppTools(server: McpServer, ctx: AppContext): void {
  const tz = ctx.config.TZ;

  defineTool(
    server,
    "listar_numeros",
    {
      title: "Listar números de WhatsApp",
      description: "Mostra os números de WhatsApp ligados a este assistente e se cada um está conectado.",
      input: {},
      annotations: READ,
    },
    async () => {
      const all = await ctx.numbers.list();
      if (!all.length) return "Nenhum número cadastrado. Use conectar_whatsapp.";
      const lines = await Promise.all(
        all.map(async (e, i) => {
          const st = await ctx.providers.wa.connectionState(ref(e));
          return `${i === 0 ? "★ " : "• "}${e.apelido}${e.telefone ? ` (${formatPhone(e.telefone)})` : ""}: ${st}`;
        }),
      );
      return `Números (★ = padrão):\n${lines.join("\n")}`;
    },
  );

  defineTool(
    server,
    "conectar_whatsapp",
    {
      title: "Conectar WhatsApp",
      description:
        "Conecta (ou reconecta) um número de WhatsApp. Com telefone, devolve um código de pareamento para digitar no celular " +
        "(WhatsApp > Dispositivos conectados > Conectar com número de telefone). Sem telefone, devolve o QR Code.",
      input: {
        apelido: z
          .string()
          .min(1)
          .max(40)
          .default("principal")
          .describe("Nome curto para este número, ex.: pessoal, loja."),
        telefone: z.string().optional().describe("Número com DDD, para receber o código de pareamento."),
      },
      annotations: WRITE_REMOTE,
    },
    async ({ apelido, telefone }) => {
      const phone = telefone ? normalizePhone(telefone) : null;
      if (telefone && !phone) throw new UserFacingError("Telefone inválido. Use DDD + número.", "telefone_invalido");
      const all = await ctx.numbers.list();
      let entry = all.find((e) => e.apelido.toLowerCase() === apelido.toLowerCase());
      if (!entry) {
        if (ctx.config.MODE === "hosted") {
          entry = all[0];
          if (!entry)
            throw new UserFacingError("Seu WhatsApp ainda está sendo preparado pelo suporte.", "sem_instancia");
        } else {
          const name =
            apelido
              .toLowerCase()
              .normalize("NFD")
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-|-$/g, "") || "principal";
          const created = await ctx.providers.wa.createInstance(name, phone ?? undefined);
          entry = { apelido, instancia: created.name, token: created.token, telefone: phone ?? undefined };
          await ctx.numbers.add(entry);
          if (ctx.config.PUBLIC_URL && ctx.config.WEBHOOK_SECRET) {
            await ctx.providers.wa
              .setWebhook(
                ref(entry),
                `${ctx.config.PUBLIC_URL.replace(/\/+$/, "")}/webhook/whatsapp/${ctx.config.WEBHOOK_SECRET}`,
              )
              .catch(() => undefined);
          }
        }
      }
      const state = await ctx.providers.wa.connectionState(ref(entry));
      if (state === "conectado") return `O número "${entry.apelido}" já está conectado. ✅`;
      const r = await ctx.providers.wa.connect(ref(entry), phone ?? entry.telefone);
      const content: Content[] = [];
      if (r.pairingCode) {
        content.push({
          type: "text",
          text:
            `Código de pareamento para "${entry.apelido}": ${r.pairingCode}\n` +
            "No celular: WhatsApp > Configurações > Dispositivos conectados > Conectar dispositivo > Conectar com número de telefone, e digite o código. Ele expira em poucos minutos.",
        });
      }
      if (r.qrImageBase64) {
        content.push({
          type: "text",
          text: "Ou escaneie este QR Code em WhatsApp > Dispositivos conectados > Conectar dispositivo:",
        });
        content.push({ type: "image", data: r.qrImageBase64, mimeType: "image/png" });
      } else if (r.qrCode && !r.pairingCode) {
        content.push({ type: "text", text: `QR Code (texto): ${r.qrCode}` });
      }
      if (!content.length)
        content.push({
          type: "text",
          text: "A conexão foi iniciada. Rode de novo em alguns segundos para ver o código.",
        });
      return { content };
    },
  );

  defineTool(
    server,
    "conversas_recentes",
    {
      title: "Conversas recentes",
      description: "Lista as conversas mais recentes (pessoas e grupos), com mensagens não lidas e a última mensagem.",
      input: {
        limite: z.number().int().min(1).max(100).default(20),
        so_nao_lidas: z.boolean().default(false).describe("Só conversas com mensagem não lida."),
        numero,
      },
      annotations: READ,
    },
    async ({ limite, so_nao_lidas, numero: apelido }) => {
      const entry = await ctx.numbers.get(apelido);
      let chats = await ctx.providers.wa.listChats(ref(entry), so_nao_lidas ? 200 : limite);
      if (so_nao_lidas) chats = chats.filter((c) => (c.unread ?? 0) > 0).slice(0, limite);
      if (!chats.length)
        return so_nao_lidas ? "Nenhuma conversa com mensagem não lida. 🎉" : "Nenhuma conversa encontrada.";
      const lines = chats.map((c) => {
        const who = c.name ?? (c.isGroup ? "Grupo" : formatPhone(c.jid));
        const when = c.lastMessageAt ? formatDateTime(new Date(c.lastMessageAt * 1000), tz) : "";
        const unread = c.unread ? ` · ${c.unread} não lida(s)` : "";
        const prev = c.preview ? `\n   «${truncate(c.preview, 90)}»` : "";
        return `• ${who}${c.isGroup ? " (grupo)" : ""}${unread}${when ? ` · ${when}` : ""}${prev}`;
      });
      return `Conversas de "${entry.apelido}":\n${lines.join("\n")}\n\nPara abrir uma: ler_conversa com o nome.`;
    },
  );

  defineTool(
    server,
    "ler_conversa",
    {
      title: "Ler conversa",
      description:
        "Lê as últimas mensagens com uma pessoa ou grupo. Áudios recentes vêm transcritos e fotos recentes vêm como imagem. " +
        "Vídeos, PDFs e mídias mais antigas vêm com um código (#abc123): abra com ver_midia quando importar.",
      input: {
        com: z.string().min(1).describe("Nome, telefone ou grupo."),
        limite: z.number().int().min(1).max(200).default(40),
        transcrever_audios: z.number().int().min(0).max(15).default(5).describe("Quantos áudios recentes transcrever."),
        mostrar_fotos: z.number().int().min(0).max(6).default(3).describe("Quantas fotos recentes mostrar."),
        numero,
      },
      annotations: READ,
    },
    async ({ com, limite, transcrever_audios, mostrar_fotos, numero: apelido }) => {
      const entry = await ctx.numbers.get(apelido);
      const inst = ref(entry);
      const who = await resolveOne(ctx, entry, com);
      const msgs = await ctx.providers.wa.getMessages(inst, who.jid, limite);
      if (!msgs.length) return `Nenhuma mensagem com ${describeRecipient(who)}.`;
      const audios = new Set(
        msgs
          .filter((m) => m.kind === "audio")
          .slice(-transcrever_audios)
          .map((m) => m.id),
      );
      const photos = new Set(
        msgs
          .filter((m) => m.kind === "imagem")
          .slice(-mostrar_fotos)
          .map((m) => m.id),
      );
      const images: Content[] = [];
      const lines: string[] = [];
      let lastDay = "";
      for (const m of msgs) {
        const d = new Date(m.timestamp * 1000);
        const day = formatDateTime(d, tz).split(",").slice(0, 2).join(",");
        if (day !== lastDay) {
          lines.push(`[${day}]`);
          lastDay = day;
        }
        const author = m.fromMe ? "Você" : (m.senderName ?? (who.isGroup ? "Alguém" : who.name));
        let body = m.text ?? "";
        if (m.kind !== "texto") {
          const code = await ctx.media.register(entry.instancia, m);
          if (m.kind === "audio" && audios.has(m.id) && ctx.providers.stt.enabled) {
            try {
              const t = await ctx.media.transcribe(inst, await ctx.media.lookup(code));
              body = `🎤 [áudio${m.seconds ? ` ${m.seconds}s` : ""}, transcrito] ${t}`;
            } catch {
              body = `🎤 [áudio ${code}, não consegui transcrever]`;
            }
          } else if (m.kind === "imagem" && photos.has(m.id)) {
            try {
              const media = await ctx.media.download(inst, await ctx.media.lookup(code));
              if (media.base64.length * 0.75 <= MAX_INLINE_IMAGE) {
                images.push({ type: "text", text: `Foto ${code} (${author}, ${formatTime(d, tz)}):` });
                images.push({ type: "image", data: media.base64, mimeType: media.mimetype.split(";")[0]! });
                body = `📷 [foto ${code}, imagem abaixo]${m.text ? ` ${m.text}` : ""}`;
              } else body = `📷 [foto ${code}, grande demais: use ver_midia]${m.text ? ` ${m.text}` : ""}`;
            } catch {
              body = `📷 [foto ${code}]${m.text ? ` ${m.text}` : ""}`;
            }
          } else if (["audio", "imagem", "video", "documento"].includes(m.kind)) {
            const extra = m.fileName ? ` "${m.fileName}"` : m.seconds ? ` ${m.seconds}s` : "";
            body = `[${KIND_LABEL[m.kind]}${extra} ${code}]${m.text ? ` ${m.text}` : ""}`;
          } else body = `[${KIND_LABEL[m.kind]}]${m.text ? ` ${m.text}` : ""}`;
        }
        lines.push(`[${formatTime(d, tz)}] ${author}: ${body}`);
      }
      const notes = await ctx.notes.get(who.phone ?? who.jid);
      const header = `Conversa com ${describeRecipient(who)} (${msgs.length} mensagens)`;
      const noteBlock = notes?.notas.length
        ? `\nSuas anotações sobre este contato:\n${notes.notas
            .slice(-5)
            .map((n) => `- ${n.texto}`)
            .join("\n")}\n`
        : "";
      return { content: [{ type: "text", text: `${header}\n${noteBlock}\n${lines.join("\n")}` }, ...images] };
    },
  );

  defineTool(
    server,
    "ver_midia",
    {
      title: "Ver mídia",
      description:
        "Abre uma mídia pelo código (#abc123): foto vem como imagem, áudio transcrito, vídeo com quadros e fala transcrita, PDF com o texto.",
      input: { codigo: z.string().min(3).describe("Código da mídia, ex.: #a1b2c3") },
      annotations: READ,
    },
    async ({ codigo }) => {
      const r = await ctx.media.lookup(codigo);
      const entry = (await ctx.numbers.list()).find((e) => e.instancia === r.instancia) ?? (await ctx.numbers.get());
      const inst = ref(entry);
      if (r.tipo === "audio") return `Transcrição do áudio ${r.codigo}:\n${await ctx.media.transcribe(inst, r)}`;
      const media = await ctx.media.download(inst, r);
      const data = Buffer.from(media.base64, "base64");
      const mime = media.mimetype.split(";")[0]!;
      if (r.tipo === "imagem" || mime.startsWith("image/")) {
        return {
          content: [
            { type: "text", text: `Foto ${r.codigo}:` },
            { type: "image", data: media.base64, mimeType: mime },
          ],
        };
      }
      if (r.tipo === "video" || mime.startsWith("video/")) {
        const { frames, audio } = await videoFramesAndAudio(data, 4);
        let speech = "";
        if (audio && ctx.providers.stt.enabled)
          speech = await ctx.media.transcribeBuffer(audio, "audio/mpeg").catch(() => "");
        const content: Content[] = [
          {
            type: "text",
            text: `Vídeo ${r.codigo}: ${frames.length} quadro(s).${speech ? `\nFala transcrita: ${speech}` : audio ? "" : "\n(sem áudio)"}`,
          },
        ];
        for (const f of frames) content.push({ type: "image", data: f.toString("base64"), mimeType: "image/jpeg" });
        return { content };
      }
      if (mime === "application/pdf" || r.nomeArquivo?.toLowerCase().endsWith(".pdf")) {
        const t = await pdfToText(data);
        return `PDF ${r.codigo}${r.nomeArquivo ? ` (${r.nomeArquivo})` : ""}:\n${t || "(sem texto extraível: pode ser um PDF escaneado)"}`;
      }
      if (mime.startsWith("text/") || /json|xml|csv/.test(mime)) {
        return `Arquivo ${r.codigo}:\n${truncate(data.toString("utf8"), 40_000)}`;
      }
      return `Mídia ${r.codigo}: ${mime}, ${Math.round(data.length / 1024)} KB${r.nomeArquivo ? `, "${r.nomeArquivo}"` : ""}. Não sei mostrar o conteúdo deste formato.`;
    },
  );

  defineTool(
    server,
    "buscar_contato",
    {
      title: "Buscar contato",
      description: "Procura contatos e grupos por nome ou telefone. Use para ter certeza de quem é antes de enviar.",
      input: { busca: z.string().min(1).describe("Nome ou telefone."), numero },
      annotations: READ,
    },
    async ({ busca, numero: apelido }) => {
      const entry = await ctx.numbers.get(apelido);
      const list = await candidates(ctx, entry, true);
      const r = resolveRecipient(busca, list, ctx.numbers.owner(entry));
      if (r.kind === "not_found") return r.reason;
      const found = r.kind === "ok" ? [r.recipient] : r.options;
      return `Encontrei:\n${found.map((x, i) => `${i + 1}. ${describeRecipient(x)}${isGroupJid(x.jid) ? ` · id ${x.jid}` : ""}`).join("\n")}`;
    },
  );
}
