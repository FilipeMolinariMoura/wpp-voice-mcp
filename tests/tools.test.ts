import { describe, expect, it } from "vitest";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { connectClient, harness, msg, OWNER, textOf, type Harness } from "./fakes.js";
import { ESSENCIAL_TOOLS, waLink } from "../src/tools/edition.js";

const ANA = "5511911111111@s.whatsapp.net";
const ANA2 = "5511922222222@s.whatsapp.net";
const BETO = "5521933333333@s.whatsapp.net";

async function setup(env: Record<string, string> = {}): Promise<{
  h: Harness;
  c: Client;
  call: (name: string, args?: Record<string, unknown>) => Promise<{ text: string; isError: boolean; raw: unknown }>;
}> {
  const h = harness(env);
  h.wa.contacts = [
    { jid: ANA, name: "Ana Souza" },
    { jid: ANA2, name: "Ana Lima" },
    { jid: BETO, name: "Beto Carvalho" },
  ];
  h.wa.chats = [
    { jid: BETO, name: "Beto Carvalho", isGroup: false, unread: 2, lastMessageAt: 1_765_700_000, preview: "oi" },
  ];
  const c = await connectClient(h.ctx);
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const raw = await c.callTool({ name, arguments: args });
    return { text: textOf(raw), isError: Boolean((raw as { isError?: boolean }).isError), raw };
  };
  return { h, c, call };
}

const draftId = (t: string) => /r-[0-9a-f]{6}/.exec(t)![0];

describe("edição essencial (diretório)", () => {
  it("só lê e prepara: nada de envio, voz, mídia gerada ou atendente", async () => {
    const h = harness();
    h.wa.contacts = [
      { jid: ANA, name: "Ana Souza" },
      { jid: ANA2, name: "Ana Lima" },
      { jid: BETO, name: "Beto Carvalho" },
    ];
    const c = await connectClient(h.ctx, "essencial");
    const { tools } = await c.listTools();
    const names = tools.map((t) => t.name).sort();
    expect(names).toEqual([...ESSENCIAL_TOOLS].sort());
    for (const n of [
      "enviar_texto",
      "enviar_audio",
      "enviar_arquivo",
      "enviar_em_massa",
      "confirmar_envio",
      "clonar_minha_voz",
      "gerar_imagem",
      "gerar_video",
      "configurar_atendente",
      "conectar_whatsapp",
      "criar_compromisso",
    ])
      expect(names).not.toContain(n);
    const all = JSON.stringify(tools);
    expect(all).not.toMatch(/atendente|confirmar_envio|clonad|veja meu_estilo|consulte antes/i);
    expect(c.getInstructions()).toContain("não envia mensagens");

    const r = await c.callTool({
      name: "preparar_resposta",
      arguments: { para: "Beto", texto: "Bora amanhã às 10h?" },
    });
    const t = textOf(r);
    expect(t).toContain("Beto Carvalho");
    expect(t).toContain(`https://wa.me/5521933333333?text=${encodeURIComponent("Bora amanhã às 10h?")}`);
    expect(t).toContain("Nada foi enviado");
    expect(h.wa.sent).toHaveLength(0);
    const blocked = await c.callTool({ name: "enviar_texto", arguments: { para: "Beto", texto: "x" } });
    expect((blocked as { isError?: boolean }).isError).toBe(true);
    expect(h.wa.sent).toHaveLength(0);
  });

  it("waLink limpa o telefone e codifica o texto", () => {
    expect(waLink("+55 (21) 93333-3333", "a & b")).toBe("https://wa.me/5521933333333?text=a%20%26%20b");
  });
});

describe("ferramentas MCP", () => {
  it("lista as 38 ferramentas com anotações", async () => {
    const { c } = await setup();
    const { tools } = await c.listTools();
    expect(tools).toHaveLength(38);
    const names = tools.map((t) => t.name);
    for (const n of [
      "enviar_texto",
      "confirmar_envio",
      "clonar_minha_voz",
      "criar_compromisso",
      "base_buscar",
      "configurar_atendente",
      "gerar_video",
      "status",
    ]) {
      expect(names).toContain(n);
    }
    expect(tools.find((t) => t.name === "listar_numeros")!.annotations?.readOnlyHint).toBe(true);
    const { resources } = await c.listResources();
    expect(resources.map((r) => r.uri)).toEqual(expect.arrayContaining(["estilo://meu", "perfil://meu"]));
  });

  it("enviar_texto cria rascunho e só envia ao confirmar", async () => {
    const { h, call } = await setup();
    const r = await call("enviar_texto", { para: "Beto", texto: "Bora amanhã?" });
    expect(r.text).toContain("Beto Carvalho");
    expect(r.text).toContain("Bora amanhã?");
    expect(h.wa.sent).toHaveLength(0);
    const id = draftId(r.text);
    const l = await call("listar_rascunhos");
    expect(l.text).toContain(id);
    const ok = await call("confirmar_envio", { rascunho: id });
    expect(ok.isError).toBe(false);
    expect(h.wa.sent[0]).toMatchObject({ to: BETO, text: "Bora amanhã?" });
    const again = await call("confirmar_envio", { rascunho: id });
    expect(again.isError).toBe(true);
  });

  it("nome ambíguo devolve opções", async () => {
    const { call } = await setup();
    const r = await call("enviar_texto", { para: "Ana", texto: "oi" });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("Ana Souza");
    expect(r.text).toContain("Ana Lima");
  });

  it("modo direto envia sem rascunho", async () => {
    const { h, call } = await setup({ CONFIRMATION_MODE: "direct" });
    await call("enviar_texto", { para: "eu", texto: "lembrete" });
    expect(h.wa.sent[0]!.to).toBe(`${OWNER}@s.whatsapp.net`);
  });

  it("descartar e agendar/cancelar", async () => {
    const { h, call } = await setup();
    const d1 = draftId((await call("enviar_texto", { para: "Beto", texto: "x" })).text);
    expect((await call("descartar_rascunho", { rascunho: d1 })).text).toMatch(/descart/i);
    const d2 = draftId((await call("enviar_audio", { para: "Beto", texto: "fala Beto" })).text);
    const ag = await call("confirmar_envio", { rascunho: d2, agendar_para: "2026-12-15T09:00" });
    expect(ag.text).toMatch(/agendad/i);
    expect((await call("listar_agendados")).text).toContain(d2);
    const past = await call("confirmar_envio", {
      rascunho: draftId((await call("enviar_texto", { para: "Beto", texto: "y" })).text),
      agendar_para: "2020-01-01T09:00",
    });
    expect(past.isError).toBe(true);
    expect((await call("cancelar_agendado", { rascunho: d2 })).isError).toBe(false);
    expect((await call("listar_agendados")).text).not.toContain(d2);
    expect(h.wa.sent).toHaveLength(0);
  });

  it("envio em massa com {nome}", async () => {
    const { h, call } = await setup();
    const r = await call("enviar_em_massa", {
      destinatarios: ["Ana Souza", "Beto", "11 98888-7777", "Fulano Inexistente"],
      texto: "Oi {nome}, a promoção começou!",
    });
    expect(r.text).toContain("lote para 3");
    expect(r.text).toContain("Oi Ana, a promoção");
    expect(r.text).toContain("Fulano Inexistente");
    await call("confirmar_envio", { rascunho: draftId(r.text) });
    for (let i = 0; i < 50 && h.wa.sent.length < 3; i++) await new Promise((res) => setTimeout(res, 5));
    expect(h.wa.sent.map((s) => s.text)).toContain("Oi Beto, a promoção começou!");
  });

  it("enviar_arquivo em base64", async () => {
    const { h, call } = await setup();
    const r = await call("enviar_arquivo", {
      para: "Beto",
      base64: Buffer.from("conteudo").toString("base64"),
      nome_arquivo: "tabela.pdf",
      mimetype: "application/pdf",
      legenda: "segue",
    });
    await call("confirmar_envio", { rascunho: draftId(r.text) });
    expect(h.wa.sent[0]!.media).toMatchObject({ kind: "document", fileName: "tabela.pdf", caption: "segue" });
  });

  it("ler_conversa transcreve áudio, mostra foto e dá código para PDF", async () => {
    const { h, call } = await setup();
    h.wa.messages.set(BETO, [
      msg({ id: "1", chatJid: BETO, text: "Olá", senderName: "Beto" }),
      msg({ id: "2", chatJid: BETO, kind: "audio", seconds: 4, mimetype: "audio/ogg" }),
      msg({ id: "3", chatJid: BETO, kind: "imagem", mimetype: "image/jpeg", text: "olha" }),
      msg({ id: "4", chatJid: BETO, kind: "documento", mimetype: "application/pdf", fileName: "orcamento.pdf" }),
    ]);
    h.wa.media.set("2", { base64: Buffer.from("voz-do-beto").toString("base64"), mimetype: "audio/ogg" });
    h.wa.media.set("3", { base64: Buffer.from("jpg").toString("base64"), mimetype: "image/jpeg" });
    const r = await call("ler_conversa", { com: "Beto" });
    expect(r.text).toContain("transcrição de voz-do-beto");
    expect(r.text).toMatch(/#[0-9a-f]{6}/);
    const content = (r.raw as { content: { type: string }[] }).content;
    expect(content.some((c) => c.type === "image")).toBe(true);
    const busca = await call("buscar_contato", { busca: "carvalho" });
    expect(busca.text).toContain("Beto Carvalho");
    const conv = await call("conversas_recentes");
    expect(conv.text).toContain("Beto Carvalho");
  });

  it("estilo, anotações e status", async () => {
    const { h, call } = await setup();
    h.wa.chats = [{ jid: BETO, name: "Beto", isGroup: false }];
    h.wa.messages.set(
      BETO,
      Array.from({ length: 12 }, (_, i) =>
        msg({
          id: `s${i}`,
          chatJid: BETO,
          fromMe: true,
          text: i % 2 ? "kkkk blz, vlw 👍" : "Opa, tudo certo? Te mando amanhã",
        }),
      ),
    );
    const est = await call("aprender_meu_estilo");
    expect(est.isError).toBe(false);
    expect((await call("meu_estilo")).text).toMatch(/kkkk|emoji/i);
    await call("anotar_contato", { contato: "Beto", nota: "Prefere áudio" });
    expect((await call("ver_anotacoes", { contato: "Beto" })).text).toContain("Prefere áudio");
    const st = await call("status");
    expect(st.text).toContain("pessoal");
    expect((await call("listar_numeros")).text).toContain("pessoal");
  });

  it("vozes: escolher e clonar só com consentimento e só áudios do próprio dono", async () => {
    const { h, call } = await setup();
    expect((await call("listar_vozes")).text).toContain("v-padrao");
    expect((await call("escolher_voz", { voz_id: "v2" })).isError).toBe(false);
    const semOk = await call("clonar_minha_voz", { consentimento: false });
    expect(semOk.isError).toBe(true);
    expect(h.tts.clones).toHaveLength(0);
    const self = `${OWNER}@s.whatsapp.net`;
    h.wa.messages.set(self, [
      msg({ id: "a1", chatJid: self, fromMe: true, kind: "audio", seconds: 40 }),
      msg({ id: "a2", chatJid: self, fromMe: false, kind: "audio", seconds: 40 }),
    ]);
    h.wa.media.set("a1", { base64: Buffer.from("minha voz").toString("base64"), mimetype: "audio/ogg" });
    const ok = await call("clonar_minha_voz", { consentimento: true });
    expect(ok.text).toContain("clone-1");
    expect(h.tts.clones[0]!.files).toHaveLength(1);
    expect((await h.ctx.voice.get()).vozId).toBe("clone-1");
  });

  it("agenda: criar, listar, mover avisando contato e cancelar", async () => {
    const { h, call } = await setup();
    const r = await call("criar_compromisso", {
      titulo: "Reunião",
      inicio: "2026-12-15T10:00",
      contato: "Beto",
      duracao_minutos: 30,
    });
    expect(r.isError).toBe(false);
    const id = /c-[0-9a-f]+/.exec(r.text)![0];
    const conflito = await call("criar_compromisso", { titulo: "Outra", inicio: "2026-12-15T10:15" });
    expect(conflito.text).toMatch(/conflit|choca|mesmo horário/i);
    expect((await call("listar_agenda", { de: "2026-12-15", ate: "2026-12-16" })).text).toContain("Reunião");
    const mv = await call("mover_compromisso", { id, novo_inicio: "2026-12-16T11:00", avisar_contato: true });
    expect(mv.text).toMatch(/r-[0-9a-f]{6}/);
    expect((await call("cancelar_compromisso", { id })).isError).toBe(false);
    expect(h.wa.sent).toHaveLength(0);
  });

  it("perfil e base de conhecimento", async () => {
    const { call } = await setup();
    await call("definir_meu_perfil", { negocio: "Barbearia", horarios: "Ter a sáb, 9h às 20h" });
    const add = await call("base_adicionar", {
      titulo: "Preços",
      texto: "Corte masculino custa 50 reais. Barba custa 35 reais.",
    });
    const id = /d-[0-9a-f]+/.exec(add.text)![0];
    expect((await call("base_buscar", { consulta: "quanto custa a barba" })).text).toContain("35 reais");
    expect((await call("base_listar")).text).toContain("Preços");
    const bad = await call("base_adicionar", { url: "http://127.0.0.1/admin" });
    expect(bad.isError).toBe(true);
    expect((await call("base_remover", { id })).isError).toBe(false);
  });

  it("atendente: configurar, status e pausar", async () => {
    const { call } = await setup({ OPENROUTER_API_KEY: "x" });
    const cfg = await call("configurar_atendente", { modo: "rascunho", horario_inicio: "09:00", horario_fim: "18:00" });
    expect(cfg.isError).toBe(false);
    expect((await call("status_atendente")).text).toContain("rascunho");
    expect((await call("pausar_atendente", { horas: 2 })).text).toMatch(/paus/i);
    expect((await call("pausar_atendente", { retomar: true })).isError).toBe(false);
  });

  it("gerar imagem e vídeo, com limite do plano", async () => {
    const { h, call } = await setup({ ENFORCE_USAGE_LIMITS: "true", LIMIT_IMAGES_MONTH: "1" });
    const img = await call("gerar_imagem", { descricao: "logo de barbearia retrô" });
    expect(img.isError).toBe(false);
    expect((img.raw as { content: { type: string }[] }).content.some((c) => c.type === "image")).toBe(true);
    const lim = await call("gerar_imagem", { descricao: "outra" });
    expect(lim.isError).toBe(true);
    expect(lim.text).toMatch(/limite/i);
    h.video.finishAfter = 2;
    const vid = await call("gerar_video", { descricao: "cadeira de barbeiro girando", duracao_segundos: 5 });
    expect(vid.isError).toBe(false);
    expect(vid.text).toMatch(/pronto|v[íi]deo/i);
    expect((await call("listar_modelos_midia")).text).toContain("bytedance/seedance-2.0");
  });

  it("conectar_whatsapp devolve código de pareamento", async () => {
    const { h, call } = await setup();
    h.wa.state = "desconectado";
    const r = await call("conectar_whatsapp", { apelido: "loja", telefone: "11 97777-6666" });
    expect(r.text).toContain("ABCD-1234");
  });
});
