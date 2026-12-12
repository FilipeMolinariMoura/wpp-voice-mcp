import { describe, expect, it } from "vitest";
import {
  normalizePhone,
  phoneVariants,
  samePhone,
  formatPhone,
  toJid,
  jidToPhone,
  isGroupJid,
  looksLikePhone,
} from "../src/domain/phone.js";
import { resolveRecipient, describeRecipient, toRecipient } from "../src/domain/recipients.js";
import { analyzeStyle, describeStyle } from "../src/domain/style.js";
import { typingDelayMs, recordingDelayMs } from "../src/domain/humanize.js";
import { fillTemplate, hasPlaceholders } from "../src/domain/template.js";
import { bm25Search } from "../src/domain/bm25.js";
import { buildIcs, escapeIcs, foldLine } from "../src/domain/ics.js";
import { mediaCode, parseMediaCode } from "../src/domain/media-code.js";

describe("telefone", () => {
  it("normaliza números brasileiros em vários formatos", () => {
    expect(normalizePhone("(11) 98765-4321")).toBe("5511987654321");
    expect(normalizePhone("+55 21 3456-7890")).toBe("552134567890");
    expect(normalizePhone("011 98765-4321")).toBe("5511987654321");
    expect(normalizePhone("5511987654321@s.whatsapp.net")).toBe("5511987654321");
    expect(normalizePhone("+1 415 555 2671")).toBe("14155552671");
    expect(normalizePhone("0055 11 987654321")).toBe("5511987654321");
  });
  it("recusa lixo, DDD inexistente e grupos", () => {
    expect(normalizePhone("123")).toBeNull();
    expect(normalizePhone("5510987654321")).toBeNull();
    expect(normalizePhone("123-456@g.us")).toBeNull();
    expect(normalizePhone("55119")).toBeNull();
  });
  it("compara com e sem o nono dígito", () => {
    expect(phoneVariants("5511987654321")).toEqual(["5511987654321", "551187654321"]);
    expect(phoneVariants("551187654321")).toContain("5511987654321");
    expect(phoneVariants("14155552671")).toEqual(["14155552671"]);
    expect(samePhone("5511987654321", "551187654321")).toBe(true);
    expect(samePhone("5511987654321", "5511987654322")).toBe(false);
  });
  it("formata e converte para jid", () => {
    expect(formatPhone("5511987654321")).toBe("+55 (11) 98765-4321");
    expect(formatPhone("552134567890")).toBe("+55 (21) 3456-7890");
    expect(formatPhone("14155552671")).toBe("+14155552671");
    expect(toJid("5511987654321")).toBe("5511987654321@s.whatsapp.net");
    expect(toJid("x@g.us")).toBe("x@g.us");
    expect(jidToPhone("5511987654321:12@s.whatsapp.net")).toBe("5511987654321");
    expect(isGroupJid("1203@g.us")).toBe(true);
    expect(looksLikePhone("11 98765-4321")).toBe(true);
    expect(looksLikePhone("Ana")).toBe(false);
  });
});

describe("destinatário", () => {
  const cands = [
    { jid: "5511911111111@s.whatsapp.net", name: "Ana Souza" },
    { jid: "5511922222222@s.whatsapp.net", name: "Ana Lima" },
    { jid: "5511933333333@s.whatsapp.net", name: "João Pedro" },
    { jid: "120363@g.us", name: "Família", isGroup: true },
  ];
  it('resolve "eu" para o dono', () => {
    const r = resolveRecipient("eu", cands, "5511999990000");
    expect(r.kind === "ok" && r.recipient.isOwner).toBe(true);
    expect(resolveRecipient("pra mim", cands).kind).toBe("not_found");
  });
  it("resolve telefone, mesmo sem nono dígito, usando o nome conhecido", () => {
    const r = resolveRecipient("11 3333-3333", [{ jid: "551133333333@s.whatsapp.net", name: "Fixo" }]);
    expect(r.kind === "ok" && r.recipient.name).toBe("Fixo");
    const r2 = resolveRecipient("(11) 93333-3333", cands);
    expect(r2.kind === "ok" && r2.recipient.name).toBe("João Pedro");
    expect(resolveRecipient("11 0000", cands).kind).toBe("not_found");
  });
  it("devolve opções quando o nome é ambíguo", () => {
    const r = resolveRecipient("ana", cands);
    expect(r.kind).toBe("ambiguous");
    if (r.kind === "ambiguous") expect(r.options.map((o) => o.name)).toEqual(["Ana Souza", "Ana Lima"]);
  });
  it("prefere o nome exato e ignora acentos", () => {
    const r = resolveRecipient("joao pedro", cands);
    expect(r.kind === "ok" && r.recipient.phone).toBe("5511933333333");
    const g = resolveRecipient("familia", cands);
    expect(g.kind === "ok" && g.recipient.isGroup).toBe(true);
    expect(resolveRecipient("120363@g.us", cands).kind).toBe("ok");
    expect(resolveRecipient("Zé", cands).kind).toBe("not_found");
    expect(resolveRecipient("", cands).kind).toBe("not_found");
  });
  it("descreve destinatários", () => {
    expect(describeRecipient(toRecipient(cands[0]!))).toBe("Ana Souza (+55 (11) 91111-1111)");
    expect(describeRecipient(toRecipient(cands[3]!))).toBe("Família (grupo)");
    expect(toRecipient({ jid: "5511911111111@s.whatsapp.net" }).name).toBe("+55 (11) 91111-1111");
  });
});

describe("estilo", () => {
  it("aprende traços do jeito de escrever", () => {
    const msgs = [
      "oi tudo bem? 😂",
      "vc vai hj?",
      "kkkkkk demais",
      "fechou, valeu",
      "oi! bora sim 😂",
      "blz, te mando dps",
      "kkkk vc é doido",
      "tmj",
      "oi, chego 18h",
      "pq vc não me avisou?",
    ];
    const p = analyzeStyle(msgs, new Date("2026-12-01T00:00:00Z"));
    expect(p.amostras).toBe(10);
    expect(p.saudacoes[0]).toBe("oi");
    expect(p.abreviacoes).toContain("vc");
    expect(p.risada).toMatch(/^k{4,6}$/);
    expect(p.emojisFavoritos).toContain("😂");
    expect(p.taxaTudoMinusculo).toBeGreaterThan(0.8);
    const d = describeStyle(p);
    expect(d).toContain("minúsculas");
    expect(d).toContain('"oi"');
    expect(d).toContain("vc");
  });
  it("pede mais amostras quando há poucas", () => {
    expect(describeStyle(analyzeStyle(["oi"]))).toContain("aprender_meu_estilo");
    expect(analyzeStyle([]).amostras).toBe(0);
  });
  it("detecta estilo formal", () => {
    const msgs = Array.from({ length: 8 }, (_, i) => `Bom dia. Segue o relatório número ${i}. Obrigado.`);
    const p = analyzeStyle(msgs);
    expect(p.taxaPontoFinal).toBeGreaterThan(0.7);
    expect(describeStyle(p)).toContain("ponto final");
    expect(describeStyle(p)).toContain("maiúscula");
  });
});

describe("humanização e modelos", () => {
  it("digitando proporcional ao tamanho, dentro dos limites", () => {
    const r = () => 0.5;
    expect(typingDelayMs("oi", {}, r)).toBe(1200);
    expect(typingDelayMs("a".repeat(100), {}, r)).toBe(5500);
    expect(typingDelayMs("a".repeat(1000), {}, r)).toBe(9000);
    expect(recordingDelayMs("a".repeat(100), r)).toBe(6500);
    const low = typingDelayMs("a".repeat(100), {}, () => 0);
    const high = typingDelayMs("a".repeat(100), {}, () => 1);
    expect(low).toBeLessThan(high);
  });
  it("preenche {nome} com o primeiro nome", () => {
    expect(fillTemplate("Oi {nome}, tudo bem?", { nome: "Ana Souza" })).toBe("Oi Ana, tudo bem?");
    expect(fillTemplate("Oi {nome}, tudo bem?", { nome: "" })).toBe("Oi, tudo bem?");
    expect(fillTemplate("{nome_completo}", { nome: "Ana Souza" })).toBe("Ana Souza");
    expect(hasPlaceholders("oi {Nome}")).toBe(true);
    expect(hasPlaceholders("oi")).toBe(false);
  });
});

describe("busca BM25", () => {
  it("acha o trecho mais relevante em português, sem acento e no plural", () => {
    const docs = [
      { id: "1", text: "Horário de funcionamento: segunda a sexta, das 9h às 18h.", meta: {} },
      { id: "2", text: "Formas de pagamento: Pix, cartão de crédito e boleto.", meta: {} },
      { id: "3", text: "Entregamos em toda a cidade. Frete grátis acima de R$ 150.", meta: {} },
    ];
    expect(bm25Search(docs, "quais os horarios de funcionamento?")[0]!.id).toBe("1");
    expect(bm25Search(docs, "aceita pix?")[0]!.id).toBe("2");
    expect(bm25Search(docs, "entrega")[0]!.id).toBe("3");
    expect(bm25Search(docs, "xyz")).toEqual([]);
    expect(bm25Search([], "pix")).toEqual([]);
  });
});

describe("ics", () => {
  it("gera calendário válido com escape e dobra de linha", () => {
    const ics = buildIcs(
      [
        {
          uid: "c-1@x",
          start: new Date("2026-12-15T17:30:00Z"),
          end: new Date("2026-12-15T18:30:00Z"),
          summary: "Reunião; com, Ana",
          description: "linha1\nlinha2",
          location: "Rua A",
        },
        {
          uid: "c-2@x",
          start: new Date("2026-12-16T17:30:00Z"),
          end: new Date("2026-12-16T18:30:00Z"),
          summary: "x",
          cancelled: true,
        },
      ],
      "Agenda",
      new Date("2026-12-14T00:00:00Z"),
    );
    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("DTSTART:20261215T173000Z");
    expect(ics).toContain("SUMMARY:Reunião\\; com\\, Ana");
    expect(ics).toContain("DESCRIPTION:linha1\\nlinha2");
    expect(ics).toContain("STATUS:CANCELLED");
    expect(escapeIcs("a\\b")).toBe("a\\\\b");
    const long = foldLine("X".repeat(200));
    expect(long.split("\r\n ").every((l) => l.length <= 75)).toBe(true);
    expect(foldLine("curta")).toBe("curta");
  });
});

describe("códigos de mídia", () => {
  it("são estáveis e reconhecíveis", () => {
    const c = mediaCode("pessoal", "ABC");
    expect(c).toMatch(/^#[0-9a-f]{6}$/);
    expect(mediaCode("pessoal", "ABC")).toBe(c);
    expect(parseMediaCode(c.slice(1).toUpperCase())).toBe(c);
    expect(parseMediaCode("nada")).toBeNull();
  });
});
