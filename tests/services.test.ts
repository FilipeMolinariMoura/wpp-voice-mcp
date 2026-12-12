import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { JsonStore } from "../src/util/store.js";
import { RateLimiter } from "../src/services/rate-limiter.js";
import { UsageMeter } from "../src/services/usage.js";
import { NumberRegistry, parseNumbersEnv } from "../src/services/numbers.js";
import { normalizeDraftId } from "../src/services/outbox.js";
import { runSchedulerTick } from "../src/services/scheduler.js";
import { toRecipient } from "../src/domain/recipients.js";
import { harness, OWNER, tmpDir } from "./fakes.js";

const ana = toRecipient({ jid: "5511911111111@s.whatsapp.net", name: "Ana" });

describe("limite de envio", () => {
  function make(now: { t: number }, limits = { perHour: 2, perDay: 3, minIntervalMs: 4000, jitterMs: 2000 }) {
    return new RateLimiter(
      new JsonStore(join(tmpDir(), "e.json"), () => ({ envios: {} })),
      limits,
      () => new Date(now.t),
      () => 0.5,
    );
  }
  it("respeita intervalo mínimo com variação, por hora e por dia", async () => {
    const now = { t: 1_000_000_000_000 };
    const l = make(now);
    expect(await l.check("a")).toEqual({ ok: true, waitMs: 0 });
    await l.record("a");
    now.t += 1000;
    expect(await l.check("a")).toEqual({ ok: true, waitMs: 4000 });
    await l.record("a");
    now.t += 10_000;
    const hour = await l.check("a");
    expect(hour.ok).toBe(false);
    if (!hour.ok) {
      expect(hour.reason).toContain("por hora");
      expect(hour.retryAt.getTime()).toBe(1_000_000_000_000 + 3_600_000 + 1000);
    }
    expect(await l.check("b")).toEqual({ ok: true, waitMs: 0 });
    now.t += 3_600_000;
    await l.record("a");
    now.t += 3_600_000;
    const day = await l.check("a");
    expect(day.ok === false && day.reason).toContain("por dia");
    expect(await l.usage("a")).toMatchObject({ ultimas24h: 3, restanteDia: 0 });
    now.t += 25 * 3_600_000;
    expect((await l.check("a")).ok).toBe(true);
  });
});

describe("medidor de consumo", () => {
  it("bloqueia acima do limite com mensagem clara e renova no mês seguinte", async () => {
    const now = { t: Date.parse("2026-12-20T12:00:00Z") };
    const m = new UsageMeter(
      new JsonStore(join(tmpDir(), "u.json"), () => ({ mes: "", uso: {} })),
      { tts_caracteres: 100, atendente_respostas: 0, imagens: 2, videos: 1, envios: 0 },
      true,
      "America/Sao_Paulo",
      () => new Date(now.t),
    );
    await m.ensure("imagens");
    await m.add("imagens");
    await m.add("imagens");
    await expect(m.ensure("imagens")).rejects.toThrow(/limite do plano.*imagens geradas \(2 de 2\)/);
    await m.ensure("atendente_respostas", 999);
    await expect(m.ensure("tts_caracteres", 101)).rejects.toThrow(/faltam 100/);
    expect((await m.snapshot()).itens.find((i) => i.metrica === "imagens")).toMatchObject({ uso: 2, limite: 2 });
    now.t = Date.parse("2027-01-02T12:00:00Z");
    await m.ensure("imagens");
    expect((await m.snapshot()).mes).toBe("2027-01");
  });
  it("não bloqueia quando enforce=false", async () => {
    const m = new UsageMeter(
      new JsonStore(join(tmpDir(), "u.json"), () => ({ mes: "", uso: {} })),
      { tts_caracteres: 1, atendente_respostas: 1, imagens: 1, videos: 1, envios: 1 },
      false,
      "America/Sao_Paulo",
    );
    await m.add("videos", 5);
    await m.ensure("videos", 5);
    expect((await m.snapshot()).itens.every((i) => i.limite === null)).toBe(true);
  });
});

describe("números", () => {
  it("lê WHATSAPP_NUMBERS e guarda novos", async () => {
    expect(parseNumbersEnv('[{"apelido":"loja","instancia":"loja","telefone":"(11) 9999-0000"}]')).toEqual([
      { apelido: "loja", instancia: "loja", telefone: "1199990000" },
    ]);
    expect(() => parseNumbersEnv("{")).toThrow(/JSON/);
    expect(() => parseNumbersEnv('[{"x":1}]')).toThrow(/apelido/);
    expect(parseNumbersEnv(undefined)).toEqual([]);
    const reg = new NumberRegistry(new JsonStore(join(tmpDir(), "n.json"), () => ({ numeros: [] })), [], OWNER);
    await expect(reg.get()).rejects.toThrow(/conectar_whatsapp/);
    await reg.add({ apelido: "Loja", instancia: "loja" });
    expect((await reg.get()).instancia).toBe("loja");
    expect((await reg.get("loja")).apelido).toBe("Loja");
    await expect(reg.get("outro")).rejects.toThrow(/Números: Loja/);
    expect(reg.owner(await reg.get())).toBe(OWNER);
    const ro = new NumberRegistry(null, [{ apelido: "a", instancia: "a" }]);
    await expect(ro.add({ apelido: "b", instancia: "b" })).rejects.toThrow(/suporte/);
  });
});

describe("caixa de saída e envio", () => {
  it("cria rascunho, envia com digitando e registra auditoria sem o texto", async () => {
    const h = harness();
    const d = await h.ctx.outbox.create({
      numero: "pessoal",
      instancia: "pessoal",
      origem: "assistente",
      tipo: "texto",
      itens: [{ para: ana, formato: "texto", texto: "Oi Ana, tudo certo?", status: "pendente" }],
    });
    expect(d.id).toMatch(/^r-[0-9a-f]{6}$/);
    expect(normalizeDraftId(d.id.slice(2).toUpperCase())).toBe(d.id);
    const r = await h.ctx.sender.send(d.id);
    expect(r).toMatchObject({ status: "enviado", enviados: 1, falhas: 0 });
    expect(h.wa.sent[0]).toMatchObject({ kind: "text", to: ana.jid, text: "Oi Ana, tudo certo?" });
    expect(h.wa.sent[0]!.delayMs).toBeGreaterThan(1000);
    const audit = await readFile(join(h.ctx.dataDir, "auditoria.jsonl"), "utf8");
    expect(audit).toContain('"acao":"envio"');
    expect(audit).not.toContain("tudo certo");
    await expect(h.ctx.sender.send(d.id)).rejects.toThrow(/não pode ser enviado/);
    expect((await h.ctx.usage.snapshot()).itens.find((i) => i.metrica === "envios")!.uso).toBe(1);
  });

  it("áudio usa a voz escolhida e conta caracteres", async () => {
    const h = harness();
    await h.ctx.voice.set({ vozId: "clone-9" });
    const d = await h.ctx.outbox.create({
      numero: "pessoal",
      instancia: "pessoal",
      origem: "assistente",
      tipo: "audio",
      itens: [{ para: ana, formato: "audio", texto: "fala comigo", status: "pendente" }],
    });
    await h.ctx.sender.send(d.id);
    expect(h.tts.spoken[0]).toEqual({ text: "fala comigo", voice: "clone-9" });
    expect(Buffer.from(h.wa.sent[0]!.audio!, "base64").toString()).toBe("audio:fala comigo");
    expect((await h.ctx.usage.snapshot()).itens.find((i) => i.metrica === "tts_caracteres")!.uso).toBe(11);
  });

  it("lote que passa do limite por hora continua agendado", async () => {
    const h = harness({ SEND_LIMIT_PER_HOUR: "2" });
    const itens = ["1", "2", "3"].map((n) => ({
      para: toRecipient({ jid: `551191111111${n}@s.whatsapp.net`, name: `C${n}` }),
      formato: "texto" as const,
      texto: `oi ${n}`,
      status: "pendente" as const,
    }));
    const d = await h.ctx.outbox.create({
      numero: "pessoal",
      instancia: "pessoal",
      origem: "assistente",
      tipo: "massa",
      itens,
    });
    const r = await h.ctx.sender.send(d.id);
    expect(r).toMatchObject({ enviados: 2, pendentes: 1, status: "agendado" });
    expect(r.motivo).toContain("por hora");
    h.now.t += 3_700_000;
    const tick = await runSchedulerTick(h.ctx);
    expect(tick.enviados).toBe(1);
    expect((await h.ctx.outbox.get(d.id)).status).toBe("enviado");
    expect(h.wa.sent.filter((s) => s.kind === "text" && s.to !== OWNER)).toHaveLength(3);
  });

  it("falha de envio marca o item e o rascunho", async () => {
    const h = harness();
    h.wa.failSend = true;
    const d = await h.ctx.outbox.create({
      numero: "pessoal",
      instancia: "pessoal",
      origem: "assistente",
      tipo: "texto",
      itens: [{ para: ana, formato: "texto", texto: "x", status: "pendente" }],
    });
    const r = await h.ctx.sender.send(d.id);
    expect(r.status).toBe("falhou");
    expect(r.linhas[0]).toContain("falha simulada");
  });

  it("DRY_RUN não envia nada de verdade", async () => {
    const h = harness({ DRY_RUN: "true" });
    const d = await h.ctx.outbox.create({
      numero: "pessoal",
      instancia: "pessoal",
      origem: "assistente",
      tipo: "texto",
      itens: [{ para: ana, formato: "texto", texto: "x", status: "pendente" }],
    });
    expect((await h.ctx.sender.send(d.id)).enviados).toBe(1);
    expect(h.wa.sent).toHaveLength(0);
  });

  it("rascunho pendente expira", async () => {
    const h = harness({ DRAFT_TTL_MINUTES: "5" });
    const d = await h.ctx.outbox.create({
      numero: "pessoal",
      instancia: "pessoal",
      origem: "assistente",
      tipo: "texto",
      itens: [{ para: ana, formato: "texto", texto: "x", status: "pendente" }],
    });
    h.now.t += 6 * 60_000;
    expect(await h.ctx.outbox.expireOld()).toBe(1);
    expect((await h.ctx.outbox.get(d.id)).status).toBe("expirado");
    await expect(h.ctx.outbox.get("r-000000")).rejects.toThrow(/Não achei/);
  });

  it("arquivo salvo no DATA_DIR vai em base64", async () => {
    const h = harness();
    const path = await h.ctx.media.save("saida", "a.pdf", Buffer.from("%PDF-1"));
    const d = await h.ctx.outbox.create({
      numero: "pessoal",
      instancia: "pessoal",
      origem: "assistente",
      tipo: "arquivo",
      itens: [
        {
          para: ana,
          formato: "arquivo",
          midia: {
            origem: "arquivo",
            valor: path,
            tipo: "document",
            mimetype: "application/pdf",
            nomeArquivo: "a.pdf",
          },
          status: "pendente",
        },
      ],
    });
    await h.ctx.sender.send(d.id);
    expect(Buffer.from(h.wa.sent[0]!.media!.media, "base64").toString()).toBe("%PDF-1");
    const bad = await h.ctx.outbox.create({
      numero: "pessoal",
      instancia: "pessoal",
      origem: "assistente",
      tipo: "arquivo",
      itens: [
        {
          para: ana,
          formato: "arquivo",
          midia: { origem: "arquivo", valor: "../../etc/passwd", tipo: "document" },
          status: "pendente",
        },
      ],
    });
    expect((await h.ctx.sender.send(bad.id)).status).toBe("falhou");
  });
});

describe("agenda", () => {
  it("cria, detecta conflito, move, cancela e manda lembretes", async () => {
    const h = harness();
    const a = h.ctx.agenda;
    const c1 = await a.create({
      titulo: "Corte",
      inicio: "2026-12-14T18:00:00.000Z",
      fim: "2026-12-14T19:00:00.000Z",
      lembretesMinutos: [60, 15],
    });
    await expect(
      a.create({
        titulo: "x",
        inicio: "2026-12-14T19:00:00.000Z",
        fim: "2026-12-14T18:00:00.000Z",
        lembretesMinutos: [],
      }),
    ).rejects.toThrow(/depois do início/);
    expect(await a.conflicts(new Date("2026-12-14T18:30:00Z"), new Date("2026-12-14T19:30:00Z"))).toHaveLength(1);
    expect(await a.conflicts(new Date("2026-12-14T18:30:00Z"), new Date("2026-12-14T19:30:00Z"), c1.id)).toHaveLength(
      0,
    );
    h.now.t = Date.parse("2026-12-14T17:05:00Z");
    expect(await a.dueReminders(new Date(h.now.t))).toHaveLength(1);
    const tick = await runSchedulerTick(h.ctx);
    expect(tick.lembretes).toBe(1);
    expect(h.wa.sent.at(-1)!.text).toContain("Lembrete: Corte");
    expect(h.wa.sent.at(-1)!.to).toBe(OWNER);
    expect(await a.dueReminders(new Date(h.now.t))).toHaveLength(0);
    const moved = await a.move(c1.id.slice(2), new Date("2026-12-15T18:00:00Z"), new Date("2026-12-15T19:00:00Z"));
    expect(moved.lembretesEnviados).toEqual([]);
    await expect(a.move(c1.id, new Date("2026-12-15T18:00:00Z"), new Date("2026-12-15T17:00:00Z"))).rejects.toThrow();
    const cancelled = await a.cancel(c1.id);
    expect(cancelled.status).toBe("cancelado");
    expect(await a.list(new Date("2026-12-01"), new Date("2026-12-31"))).toHaveLength(0);
    expect(await a.list(new Date("2026-12-01"), new Date("2026-12-31"), true)).toHaveLength(1);
    const secret = await a.icsSecret();
    expect(await a.icsSecret()).toBe(secret);
    expect(await a.peekIcsSecret()).toBe(secret);
    expect(await a.ics("Agenda")).toContain("STATUS:CANCELLED");
    await expect(a.get("c-nada")).rejects.toThrow(/Não achei/);
  });
});

describe("base de conhecimento e anotações", () => {
  it("perfil, documentos e busca", async () => {
    const h = harness();
    const k = h.ctx.knowledge;
    await k.setProfile({ negocio: "Ótica no centro", precos: "Exame grátis na compra" });
    await k.setProfile({ precos: "" });
    const p = await k.profile();
    expect(p.precos).toBeUndefined();
    expect(k.profileText(p)).toContain("Negócio: Ótica no centro");
    const d = await k.add("Horários", "Abrimos de segunda a sábado, das 9h às 19h. Domingo fechado.", "texto");
    await k.add("", "Aceitamos Pix, cartão em até 10x e boleto para empresas.", "texto");
    await expect(k.add("x", "curto", "texto")).rejects.toThrow(/curto/);
    const hits = await k.search("vocês abrem domingo?");
    expect(hits[0]!.meta.docId).toBe(d.id);
    expect((await k.list())[1]!.titulo).toContain("Aceitamos Pix");
    await k.remove(d.id.slice(2));
    expect(await k.list()).toHaveLength(1);
    await expect(k.get("d-x")).rejects.toThrow();
  });
  it("base cheia avisa", async () => {
    const h = harness({ KB_MAX_DOCS: "1" });
    await h.ctx.knowledge.add("a", "conteúdo suficiente para entrar na base", "texto");
    await expect(h.ctx.knowledge.add("b", "conteúdo suficiente para entrar na base", "texto")).rejects.toThrow(
      /base_remover/,
    );
  });
  it("anotações por contato", async () => {
    const h = harness();
    const n = await h.ctx.notes.add("5511911111111", "Ana", "prefere áudio");
    expect((await h.ctx.notes.get("5511911111111"))!.notas[0]!.texto).toBe("prefere áudio");
    expect(await h.ctx.notes.remove("5511911111111", n.id)).toBe(true);
    expect(await h.ctx.notes.remove("x", n.id)).toBe(false);
    expect(Object.keys(await h.ctx.notes.all())).toEqual(["5511911111111"]);
  });
});

describe("notificação ao dono", () => {
  it("manda para o OWNER_PHONE e falha sem ele", async () => {
    const h = harness();
    expect(await h.ctx.notifyOwner("oi")).toBe(true);
    expect(h.wa.sent[0]).toMatchObject({ to: OWNER, text: "oi" });
    h.wa.failSend = true;
    expect(await h.ctx.notifyOwner("oi")).toBe(false);
  });
});
