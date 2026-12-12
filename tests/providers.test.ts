import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EvolutionProvider } from "../src/providers/whatsapp/evolution.js";
import { UazapiProvider } from "../src/providers/whatsapp/uazapi.js";
import { createWhatsAppProvider } from "../src/providers/whatsapp/index.js";
import { parseBaileysContent, parseEvolutionRecord, parseUazapiMessage } from "../src/providers/whatsapp/parse.js";
import { ElevenLabsStt, ElevenLabsTts } from "../src/providers/voice/elevenlabs.js";
import { FishTts } from "../src/providers/voice/fish.js";
import { OpenAiCompatibleStt, OpenAiCompatibleTts } from "../src/providers/voice/openai-compatible.js";
import { createStt, createTts } from "../src/providers/voice/index.js";
import { OpenRouterClient } from "../src/providers/ai/openrouter.js";
import { loadConfig } from "../src/config.js";
import { baseEnv, tmpDir } from "./fakes.js";

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}
let calls: Call[] = [];
let responder: (url: string, init: RequestInit) => Response = () => new Response("{}");

beforeEach(() => {
  calls = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const headers = Object.fromEntries(
      Object.entries((init.headers as Record<string, string>) ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
    );
    let body: unknown = init.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        /* texto */
      }
    }
    calls.push({ url: String(url), method: init.method ?? "GET", headers, body });
    return responder(String(url), init);
  });
});
afterEach(() => vi.unstubAllGlobals());

const json = (v: unknown, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });

describe("Evolution API", () => {
  const evo = new EvolutionProvider("http://evo.local/", "k");
  const inst = { name: "minha loja" };

  it("envia texto, áudio e mídia com o cabeçalho apikey", async () => {
    responder = () => json({ key: { id: "MSG1" } });
    expect(await evo.sendText(inst, "5511911112222@s.whatsapp.net", "oi", { delayMs: 1500, quotedId: "Q" })).toEqual({
      id: "MSG1",
    });
    expect(calls[0]).toMatchObject({
      url: "http://evo.local/message/sendText/minha%20loja",
      method: "POST",
      headers: { apikey: "k" },
      body: { number: "5511911112222", text: "oi", delay: 1500, quoted: { key: { id: "Q" } } },
    });
    await evo.sendAudio(inst, "120363@g.us", "BASE64");
    expect(calls[1]).toMatchObject({
      url: expect.stringContaining("/message/sendWhatsAppAudio/"),
      body: { number: "120363@g.us", audio: "BASE64", encoding: true },
    });
    await evo.sendMedia(inst, {
      to: "5511911112222",
      kind: "document",
      media: "B",
      mimetype: "application/pdf",
      fileName: "a.pdf",
      caption: "c",
    });
    expect(calls[2]!.body).toMatchObject({ mediatype: "document", fileName: "a.pdf", caption: "c" });
    await evo.sendPresence(inst, "5511911112222", "composing", 1000);
    expect(calls[3]!.url).toContain("/chat/sendPresence/");
  });

  it("lê conversas, contatos e mensagens", async () => {
    responder = (url) => {
      if (url.includes("findChats"))
        return json([
          { remoteJid: "status@broadcast" },
          {
            remoteJid: "5511911112222@s.whatsapp.net",
            pushName: "Ana",
            unreadCount: 2,
            lastMessage: {
              key: { id: "x", remoteJid: "5511911112222@s.whatsapp.net", fromMe: false },
              message: { conversation: "oi" },
              messageTimestamp: 200,
            },
          },
          { id: "1203@g.us", subject: "Família", updatedAt: "2026-12-01T00:00:00Z" },
        ]);
      if (url.includes("findContacts"))
        return json([{ remoteJid: "5511911112222@s.whatsapp.net", pushName: "Ana" }, { remoteJid: "abc@lid" }]);
      if (url.includes("findMessages"))
        return json({
          messages: {
            records: [
              { key: { id: "2", remoteJid: "j", fromMe: true }, message: { conversation: "b" }, messageTimestamp: 20 },
              {
                key: { id: "1", remoteJid: "j", fromMe: false },
                message: { audioMessage: { seconds: 5, mimetype: "audio/ogg" } },
                messageTimestamp: 10,
              },
            ],
          },
        });
      return json({});
    };
    const chats = await evo.listChats(inst, 10);
    expect(chats.map((c) => c.jid)).toEqual(["1203@g.us", "5511911112222@s.whatsapp.net"]);
    expect(chats[1]).toMatchObject({ name: "Ana", unread: 2, preview: "oi" });
    expect(await evo.findContacts(inst)).toEqual([{ jid: "5511911112222@s.whatsapp.net", name: "Ana" }]);
    const msgs = await evo.getMessages(inst, "j", 10);
    expect(msgs.map((m) => m.id)).toEqual(["1", "2"]);
    expect(msgs[0]).toMatchObject({ kind: "audio", seconds: 5 });
  });

  it("baixa mídia, estado, conexão, instância e webhook", async () => {
    responder = (url) => {
      if (url.includes("getBase64")) return json({ base64: "QUJD", mimetype: "image/jpeg" });
      if (url.includes("connectionState")) return json({ instance: { state: "open" } });
      if (url.includes("instance/connect"))
        return json({ pairingCode: "WZYX-1234", code: "2@abc", base64: "data:image/png;base64,QQ==" });
      if (url.includes("instance/create")) return json({ hash: { apikey: "tok" } });
      return json({});
    };
    expect(await evo.downloadMedia(inst, "M")).toEqual({ base64: "QUJD", mimetype: "image/jpeg", fileName: undefined });
    expect(await evo.connectionState(inst)).toBe("conectado");
    expect(await evo.connect(inst, "5511911112222")).toEqual({
      pairingCode: "WZYX-1234",
      qrCode: "2@abc",
      qrImageBase64: "QQ==",
    });
    expect(calls.at(-1)!.url).toContain("?number=5511911112222");
    expect(await evo.createInstance("wvm-1", "5511911112222")).toEqual({ name: "wvm-1", token: "tok" });
    expect(calls.at(-1)!.body).toMatchObject({
      instanceName: "wvm-1",
      integration: "WHATSAPP-BAILEYS",
      number: "5511911112222",
    });
    await evo.setWebhook(inst, "https://x/webhook");
    expect(calls.at(-1)!.body).toEqual({
      webhook: { enabled: true, url: "https://x/webhook", byEvents: false, base64: false, events: ["MESSAGES_UPSERT"] },
    });
    responder = () => json({ erro: "x" }, 500);
    expect(await evo.connectionState(inst)).toBe("desconhecido");
  });

  it("entende o webhook MESSAGES_UPSERT", () => {
    const out = evo.parseWebhook({
      event: "MESSAGES_UPSERT",
      instance: "loja",
      data: {
        key: { id: "A", remoteJid: "1203@g.us", fromMe: false, participant: "5511@s.whatsapp.net" },
        pushName: "Bia",
        message: { extendedTextMessage: { text: "olá" } },
        messageTimestamp: 5,
      },
    });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ instance: "loja", isGroup: true, pushName: "Bia", message: { text: "olá" } });
    expect(evo.parseWebhook({ event: "connection.update" })).toEqual([]);
  });
});

describe("uazapi", () => {
  const uaz = new UazapiProvider("https://x.uazapi.com", "adm");
  const inst = { name: "loja", token: "tk" };
  it("usa token da instância e admintoken", async () => {
    responder = (url) =>
      url.endsWith("/instance/init")
        ? json({ token: "novo" })
        : url.endsWith("/instance/status")
          ? json({ instance: { status: "connected" } })
          : json({ messageid: "U1" });
    expect(await uaz.sendText(inst, "5511911112222@s.whatsapp.net", "oi")).toEqual({ id: "U1" });
    expect(calls[0]).toMatchObject({
      url: "https://x.uazapi.com/send/text",
      headers: { token: "tk" },
      body: { number: "5511911112222", text: "oi" },
    });
    await uaz.sendAudio(inst, "5511911112222", "B");
    expect(calls[1]!.body).toMatchObject({ type: "ptt", file: "B" });
    expect(await uaz.createInstance("wvm-1")).toEqual({ name: "wvm-1", token: "novo" });
    expect(calls[2]!.headers).toMatchObject({ admintoken: "adm" });
    expect(await uaz.connectionState(inst)).toBe("conectado");
    await uaz.setWebhook(inst, "https://h");
    expect(calls.at(-1)!.body).toEqual({
      enabled: true,
      url: "https://h",
      events: ["messages"],
      excludeMessages: ["wasSentByApi"],
    });
    await expect(uaz.sendText({ name: "sem" }, "1", "x")).rejects.toThrow(/token/);
  });
  it("lê chats, contatos e conecta", async () => {
    responder = (url) => {
      if (url.endsWith("/chat/find"))
        return json({
          chats: [
            {
              wa_chatid: "5511911112222@s.whatsapp.net",
              wa_contactName: "Ana",
              wa_lastMsgTimestamp: 1_700_000_000_000,
              wa_unreadCount: 1,
            },
          ],
        });
      if (url.endsWith("/contacts")) return json([{ jid: "5511911112222@s.whatsapp.net", contactName: "Ana" }]);
      if (url.endsWith("/instance/connect"))
        return json({ instance: { paircode: "AAAA-BBBB", qrcode: "data:image/png;base64,Zg==" } });
      if (url.endsWith("/message/download")) return json({ base64Data: "Zg==", mimetype: "audio/ogg" });
      if (url.endsWith("/message/find"))
        return json({
          messages: [
            {
              messageid: "m1",
              chatid: "5511911112222@s.whatsapp.net",
              fromMe: false,
              messageTimestamp: 1_700_000_000_000,
              messageType: "conversation",
              text: "oi",
            },
          ],
        });
      return json({});
    };
    expect((await uaz.listChats(inst, 5))[0]).toMatchObject({ name: "Ana", lastMessageAt: 1_700_000_000, unread: 1 });
    expect(await uaz.findContacts(inst)).toEqual([{ jid: "5511911112222@s.whatsapp.net", name: "Ana" }]);
    expect(await uaz.connect(inst, "5511911112222")).toMatchObject({ pairingCode: "AAAA-BBBB", qrImageBase64: "Zg==" });
    expect((await uaz.downloadMedia(inst, "m1")).base64).toBe("Zg==");
    expect((await uaz.getMessages(inst, "5511911112222@s.whatsapp.net", 5))[0]).toMatchObject({ id: "m1", text: "oi" });
  });
  it("entende o webhook de mensagens", () => {
    const out = uaz.parseWebhook({
      EventType: "messages",
      instanceName: "loja",
      message: {
        messageid: "z",
        chatid: "5511911112222@s.whatsapp.net",
        fromMe: false,
        messageTimestamp: 1_700_000_000_000,
        messageType: "conversation",
        text: "opa",
        senderName: "Ana",
      },
    });
    expect(out[0]).toMatchObject({ instance: "loja", pushName: "Ana", message: { text: "opa" } });
    expect(uaz.parseWebhook({ EventType: "presence" })).toEqual([]);
  });
});

describe("parse de mensagens", () => {
  it("cobre os tipos comuns", () => {
    expect(parseBaileysContent({ imageMessage: { caption: "foto", mimetype: "image/jpeg" } })).toMatchObject({
      kind: "imagem",
      text: "foto",
    });
    expect(parseBaileysContent({ documentMessage: { fileName: "a.pdf", mimetype: "application/pdf" } })).toMatchObject({
      kind: "documento",
      fileName: "a.pdf",
    });
    expect(parseBaileysContent({ videoMessage: { seconds: 9 } })).toMatchObject({ kind: "video", seconds: 9 });
    expect(parseBaileysContent({ stickerMessage: {} }).kind).toBe("figurinha");
    expect(parseBaileysContent({ locationMessage: { degreesLatitude: 1, degreesLongitude: 2 } }).kind).toBe(
      "localizacao",
    );
    expect(parseBaileysContent({ ephemeralMessage: { message: { conversation: "x" } } })).toMatchObject({ text: "x" });
    expect(parseEvolutionRecord({})).toBeNull();
    expect(parseUazapiMessage(null)).toBeNull();
  });
});

describe("vozes", () => {
  it("ElevenLabs: síntese, vozes, clonagem e transcrição", async () => {
    responder = (url) => {
      if (url.includes("/text-to-speech/"))
        return new Response(Buffer.from("mp3"), { headers: { "content-type": "audio/mpeg" } });
      if (url.endsWith("/v1/voices"))
        return json({ voices: [{ voice_id: "v1", name: "Ana", category: "cloned", labels: { accent: "brazilian" } }] });
      if (url.endsWith("/v1/voices/add")) return json({ voice_id: "novo", requires_verification: true });
      if (url.endsWith("/v1/speech-to-text")) return json({ text: " olá mundo " });
      return json({});
    };
    const tts = new ElevenLabsTts("chave", "padrao", "eleven_multilingual_v2");
    const a = await tts.synthesize("oi");
    expect(a.audio.toString()).toBe("mp3");
    expect(calls[0]!.url).toContain("/v1/text-to-speech/padrao?output_format=mp3_44100_128");
    expect(calls[0]!.headers["xi-api-key"]).toBe("chave");
    expect(calls[0]!.body).toMatchObject({ text: "oi", model_id: "eleven_multilingual_v2" });
    expect((await tts.listVoices())[0]).toMatchObject({ id: "v1", name: "Ana" });
    const c = await tts.cloneVoice(
      "Minha voz",
      [{ data: Buffer.from("a"), mimetype: "audio/ogg", filename: "a.ogg" }],
      "desc",
    );
    expect(c).toEqual({ voiceId: "novo", requiresVerification: true });
    const form = calls.at(-1)!.body as FormData;
    expect(form.get("name")).toBe("Minha voz");
    expect(form.getAll("files")).toHaveLength(1);
    const stt = new ElevenLabsStt("chave", "scribe_v1", "pt");
    expect(await stt.transcribe({ data: Buffer.from("a"), mimetype: "audio/ogg", filename: "a.ogg" })).toBe(
      "olá mundo",
    );
    expect((calls.at(-1)!.body as FormData).get("model_id")).toBe("scribe_v1");
  });

  it("Fish Audio e compatível com OpenAI (Kokoro/Whisper)", async () => {
    responder = (url) =>
      url.includes("transcriptions")
        ? json({ text: "ok" })
        : new Response(Buffer.from("aud"), { headers: { "content-type": "audio/mpeg" } });
    const fish = new FishTts("fk", "ref1", "s2.1-pro-free");
    await fish.synthesize("oi");
    expect(calls[0]).toMatchObject({
      url: "https://api.fish.audio/v1/tts",
      headers: { authorization: "Bearer fk", model: "s2.1-pro-free" },
      body: { text: "oi", reference_id: "ref1" },
    });
    await expect(fish.cloneVoice()).rejects.toThrow();
    const oai = new OpenAiCompatibleTts("http://kokoro:8880/v1", "", "kokoro", "pf_dora");
    await oai.synthesize("bom dia");
    expect(calls[1]).toMatchObject({
      url: "http://kokoro:8880/v1/audio/speech",
      body: { model: "kokoro", voice: "pf_dora", input: "bom dia" },
    });
    expect((await oai.listVoices()).map((v) => v.id)).toContain("pm_alex");
    const w = new OpenAiCompatibleStt("http://whisper:8000/v1", "", "Systran/faster-whisper-small", "pt");
    expect(await w.transcribe({ data: Buffer.from("x"), mimetype: "audio/ogg", filename: "x.ogg" })).toBe("ok");
  });

  it("fábricas escolhem o provedor pelo .env", () => {
    const dir = tmpDir();
    expect(createTts(loadConfig(baseEnv(dir))).name).toBe("none");
    expect(createTts(loadConfig(baseEnv(dir, { TTS_PROVIDER: "elevenlabs", ELEVENLABS_API_KEY: "k" }))).name).toBe(
      "elevenlabs",
    );
    expect(createTts(loadConfig(baseEnv(dir, { TTS_PROVIDER: "openai" }))).name).toBe("openai");
    expect(createStt(loadConfig(baseEnv(dir, { STT_PROVIDER: "elevenlabs", ELEVENLABS_API_KEY: "k" }))).enabled).toBe(
      true,
    );
    expect(createStt(loadConfig(baseEnv(dir))).enabled).toBe(false);
    expect(createWhatsAppProvider(loadConfig(baseEnv(dir))).name).toBe("evolution");
    expect(
      createWhatsAppProvider(
        loadConfig(baseEnv(dir, { WHATSAPP_PROVIDER: "uazapi", UAZAPI_URL: "https://x.uazapi.com" })),
      ).name,
    ).toBe("uazapi");
  });
});

describe("OpenRouter", () => {
  const or = new OpenRouterClient({
    apiKey: "ork",
    baseUrl: "https://openrouter.ai/api/v1",
    appUrl: "https://github.com/x",
    appName: "wvm",
    chatModel: "google/gemini-3.6-flash",
    imageModel: "bytedance-seed/seedream-4.5",
    videoModel: "bytedance/seedance-2.0",
  });

  it("chat com resposta em JSON", async () => {
    responder = () => json({ choices: [{ message: { content: ' {"resposta":"oi"} ' } }] });
    expect(await or.chat([{ role: "user", content: "oi" }], { json: true })).toBe('{"resposta":"oi"}');
    expect(calls[0]).toMatchObject({
      url: "https://openrouter.ai/api/v1/chat/completions",
      headers: { authorization: "Bearer ork", "http-referer": "https://github.com/x", "x-title": "wvm" },
      body: { model: "google/gemini-3.6-flash", response_format: { type: "json_object" } },
    });
  });

  it("imagem em base64 ou URL", async () => {
    responder = () =>
      json({
        data: [{ b64_json: Buffer.from("png").toString("base64"), media_type: "image/png" }],
        usage: { cost: 0.04 },
      });
    const img = await or.generateImage("gato", { aspectRatio: "1:1" });
    expect(img).toMatchObject({ mimetype: "image/png", cost: 0.04 });
    expect(calls[0]).toMatchObject({
      url: "https://openrouter.ai/api/v1/images",
      body: { model: "bytedance-seed/seedream-4.5", prompt: "gato", n: 1, aspect_ratio: "1:1" },
    });
    responder = (url) =>
      url.endsWith("/images")
        ? json({ data: [{ url: "https://cdn.x/img.webp" }] })
        : new Response(Buffer.from("webp"), { headers: { "content-type": "image/webp" } });
    expect((await or.generateImage("cão")).mimetype).toBe("image/webp");
    responder = () => json({ data: [] });
    await expect(or.generateImage("nada")).rejects.toThrow(/nenhuma imagem/);
  });

  it("vídeo: envia, consulta e baixa", async () => {
    responder = (url, init) => {
      if (url.endsWith("/videos") && init.method === "POST")
        return json({ id: "job9", polling_url: "x", status: "pending" }, 202);
      if (url.endsWith("/videos/job9"))
        return json({ id: "job9", status: "completed", progress: 100, usage: { cost: 0.5 } });
      return new Response(Buffer.from("mp4"), { headers: { "content-type": "video/mp4" } });
    };
    const v = or.asVideoProvider();
    expect(await v.submit("praia", { durationSec: 5, aspectRatio: "9:16" })).toMatchObject({
      id: "job9",
      status: "pending",
    });
    expect(calls[0]!.body).toMatchObject({
      model: "bytedance/seedance-2.0",
      duration: 5,
      aspect_ratio: "9:16",
      resolution: "720p",
    });
    expect(await v.poll("job9")).toMatchObject({ status: "completed", cost: 0.5 });
    const d = await v.download("job9");
    expect(d.data.toString()).toBe("mp4");
    expect(calls.at(-1)!.url).toBe("https://openrouter.ai/api/v1/videos/job9/content?index=0");
    expect(calls.at(-1)!.headers.authorization).toBe("Bearer ork");
  });

  it("sem chave avisa com clareza", async () => {
    const semChave = new OpenRouterClient({
      baseUrl: "https://openrouter.ai/api/v1",
      chatModel: "a",
      imageModel: "b",
      videoModel: "c",
    });
    expect(semChave.enabled).toBe(false);
    await expect(semChave.chat([])).rejects.toThrow(/OPENROUTER_API_KEY/);
  });
});
