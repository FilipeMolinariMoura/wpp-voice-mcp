import { describe, expect, it } from "vitest";
import { parseModelReply, wantsHuman, withinHours } from "../src/services/attendant.js";
import type { IncomingMessage } from "../src/providers/whatsapp/types.js";
import { harness, msg, OWNER } from "./fakes.js";

const CLI = "5511944445555@s.whatsapp.net";
function incoming(text: string, id = "w1", extra: Partial<IncomingMessage> = {}): IncomingMessage {
  return {
    instance: "pessoal",
    isGroup: false,
    pushName: "Carla Dias",
    message: msg({ id, chatJid: CLI, text }),
    ...extra,
  };
}

describe("atendente: funções puras", () => {
  it("lê a resposta do modelo mesmo com cercas de código", () => {
    expect(parseModelReply('```json\n{"resposta":"Oi","precisaHumano":false}\n```')).toMatchObject({
      resposta: "Oi",
      precisaHumano: false,
    });
    expect(parseModelReply("texto solto")).toMatchObject({ resposta: "texto solto", precisaHumano: true });
    expect(parseModelReply("")).toMatchObject({ resposta: "", precisaHumano: false });
  });
  it("detecta pedido de humano e horário", () => {
    expect(wantsHuman("quero falar com um atendente", ["atendente", "humano"])).toBe(true);
    expect(wantsHuman("qual o horário?", ["atendente"])).toBe(false);
    const cfg = { horario: { inicio: "08:00", fim: "18:00", dias: [1, 2, 3, 4, 5] } };
    expect(withinHours(cfg as never, new Date("2026-12-14T13:00:00Z"), "America/Sao_Paulo")).toBe(true);
    expect(withinHours(cfg as never, new Date("2026-12-14T23:00:00Z"), "America/Sao_Paulo")).toBe(false);
    expect(withinHours(cfg as never, new Date("2026-12-13T13:00:00Z"), "America/Sao_Paulo")).toBe(false);
  });
});

describe("atendente: fluxo", () => {
  it("desligado ignora; rascunho avisa o dono sem enviar ao cliente", async () => {
    const h = harness({ OPENROUTER_API_KEY: "x" });
    expect((await h.ctx.attendant.handle(h.ctx, incoming("oi"))).tipo).toBe("ignorado");
    await h.ctx.attendant.configure({ modo: "rascunho" });
    await h.ctx.knowledge.add("Horário", "Funcionamos de segunda a sexta das 9h às 18h.", "texto");
    const out = await h.ctx.attendant.handle(h.ctx, incoming("vocês funcionam na segunda?"));
    expect(out.tipo).toBe("rascunho");
    expect(h.wa.sent).toHaveLength(1);
    expect(h.wa.sent[0]!.to).toBe(OWNER);
    expect(h.wa.sent[0]!.text).toContain("Funcionamos das 9h");
    const prompt = h.llm.calls[0]!.map((m) => m.content).join("\n");
    expect(prompt).toContain("segunda a sexta");
    expect(prompt).toMatch(/robô ou uma IA/);
    expect((await h.ctx.attendant.handle(h.ctx, incoming("vocês funcionam na segunda?"))).motivo).toBe("repetida");
  });

  it("automático responde dentro do horário e respeita grupos, pausa e handoff", async () => {
    const h = harness({ OPENROUTER_API_KEY: "x" });
    await h.ctx.attendant.configure({ modo: "automatico" });
    const ok = await h.ctx.attendant.handle(h.ctx, incoming("oi, tudo bem?", "a1"));
    expect(ok.tipo).toBe("enviado");
    expect(h.wa.sent[0]!.to).toBe(CLI);
    expect((await h.ctx.attendant.handle(h.ctx, incoming("oi", "a2", { isGroup: true }))).motivo).toBe("grupo");
    expect(
      (
        await h.ctx.attendant.handle(h.ctx, {
          ...incoming("x", "a3"),
          message: msg({ id: "a3", chatJid: CLI, fromMe: true, text: "x" }),
        })
      ).tipo,
    ).toBe("ignorado");
    const hum = await h.ctx.attendant.handle(
      h.ctx,
      incoming("quero falar com o Filipe, atendente humano por favor", "a4"),
    );
    expect(hum.tipo).toBe("humano");
    expect((await h.ctx.attendant.handle(h.ctx, incoming("e aí?", "a5"))).motivo).toMatch(/humano/);
    await h.ctx.attendant.pause(2);
    expect(
      (
        await h.ctx.attendant.handle(
          h.ctx,
          incoming("oi", "a6", { message: msg({ id: "a6", chatJid: "5511900001111@s.whatsapp.net", text: "oi" }) }),
        )
      ).motivo,
    ).toBe("atendente pausado");
  });

  it("modelo inseguro vira rascunho e fora do horário também", async () => {
    const h = harness({ OPENROUTER_API_KEY: "x" }, Date.parse("2026-12-14T23:30:00Z"));
    await h.ctx.attendant.configure({ modo: "automatico" });
    const fora = await h.ctx.attendant.handle(h.ctx, incoming("oi", "b1"));
    expect(fora).toMatchObject({ tipo: "rascunho" });
    expect(fora.motivo).toContain("fora do horário");
    h.now.t = Date.parse("2026-12-15T13:00:00Z");
    h.llm.reply = JSON.stringify({
      resposta: "Vou confirmar e te retorno.",
      precisaHumano: true,
      motivo: "preço não está na base",
    });
    const inseguro = await h.ctx.attendant.handle(h.ctx, incoming("quanto custa?", "b2"));
    expect(inseguro.motivo).toContain("preço não está na base");
  });

  it("transcreve áudio antes de responder", async () => {
    const h = harness({ OPENROUTER_API_KEY: "x" });
    await h.ctx.attendant.configure({ modo: "rascunho" });
    h.wa.media.set("au1", { base64: Buffer.from("qual o endereço").toString("base64"), mimetype: "audio/ogg" });
    const out = await h.ctx.attendant.handle(h.ctx, {
      instance: "pessoal",
      isGroup: false,
      message: msg({ id: "au1", chatJid: CLI, kind: "audio", seconds: 3 }),
    });
    expect(out.tipo).toBe("rascunho");
    expect(h.stt.calls).toBe(1);
    expect(h.llm.calls[0]!.at(-1)!.content).toContain("transcrição de qual o endereço");
  });

  it("sem chave do OpenRouter não responde", async () => {
    const h = harness();
    h.llm.enabled = false;
    await h.ctx.attendant.configure({ modo: "automatico" });
    expect((await h.ctx.attendant.handle(h.ctx, incoming("oi", "c1"))).motivo).toContain("OPENROUTER");
  });
});
