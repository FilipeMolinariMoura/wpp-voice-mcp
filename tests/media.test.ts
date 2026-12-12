import { beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isPrivateAddress, safeFetch } from "../src/services/safe-fetch.js";
import { extFor, pdfToText, videoFramesAndAudio } from "../src/services/media.js";
import { Scheduler } from "../src/services/scheduler.js";
import { connectClient, harness, msg, textOf, tmpDir } from "./fakes.js";

function has(bin: string): boolean {
  try {
    execFileSync(bin, ["-v"], { stdio: "ignore" });
    return true;
  } catch (e) {
    return (e as { code?: string }).code !== "ENOENT";
  }
}

/** PDF mínimo, montado na mão, com uma linha de texto. */
function tinyPdf(text: string): Buffer {
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    null,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const stream = `BT /F1 18 Tf 20 80 Td (${text}) Tj ET`;
  objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out +=
    `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` +
    offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

const hasPdf = has("pdftotext");
const hasFfmpeg = has("ffmpeg");
let video: Buffer | null = null;
beforeAll(() => {
  if (!hasFfmpeg) return;
  const out = join(tmpDir(), "v.mp4");
  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "testsrc=duration=2:size=160x120:rate=10",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:duration=2",
      "-shortest",
      "-pix_fmt",
      "yuv420p",
      out,
    ],
    { stdio: "ignore" },
  );
  video = readFileSync(out);
});

describe("proteção de URL (SSRF)", () => {
  it("reconhece endereços internos", () => {
    for (const ip of [
      "127.0.0.1",
      "10.1.2.3",
      "172.16.0.1",
      "192.168.0.10",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:10.0.0.1",
      "224.0.0.1",
    ]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    for (const ip of ["8.8.8.8", "1.1.1.1", "2606:4700::1111", "172.32.0.1"])
      expect(isPrivateAddress(ip), ip).toBe(false);
  });
  it("recusa esquemas, credenciais e hosts internos antes de conectar", async () => {
    await expect(safeFetch("ftp://exemplo.com/a", 1000)).rejects.toThrow(/http/);
    await expect(safeFetch("nada", 1000)).rejects.toThrow(/inválida/);
    await expect(safeFetch("http://user:pw@exemplo.com/", 1000)).rejects.toThrow(/senha/);
    await expect(safeFetch("http://127.0.0.1:8080/", 1000)).rejects.toThrow(/rede interna/);
    await expect(safeFetch("http://[::1]/", 1000)).rejects.toThrow(/rede interna/);
    await expect(safeFetch("http://localhost/", 1000)).rejects.toThrow(/rede interna/);
    await expect(safeFetch("http://metadata.google.internal/", 1000)).rejects.toThrow(/rede interna/);
  });
});

describe("mídia", () => {
  it("extensões por tipo", () => {
    expect(extFor("audio/ogg; codecs=opus")).toBe("ogg");
    expect(extFor("application/pdf")).toBe("pdf");
    expect(extFor(undefined)).toBe("bin");
  });

  it.runIf(hasPdf)("extrai texto de PDF", async () => {
    expect(await pdfToText(tinyPdf("Tabela de precos 2027"))).toContain("Tabela de precos 2027");
  });

  it.runIf(hasFfmpeg)("tira quadros e áudio de vídeo", async () => {
    const r = await videoFramesAndAudio(video!, 3);
    expect(r.frames.length).toBeGreaterThan(0);
    expect(r.frames[0]!.subarray(0, 2).toString("hex")).toBe("ffd8");
    expect(r.audio?.length).toBeGreaterThan(100);
  });

  it("transcrição fica em cache", async () => {
    const h = harness();
    const m = msg({ id: "aud", chatJid: "5511911112222@s.whatsapp.net", kind: "audio", mimetype: "audio/ogg" });
    h.wa.media.set("aud", { base64: Buffer.from("teste").toString("base64"), mimetype: "audio/ogg" });
    const code = await h.ctx.media.register("pessoal", m);
    expect(await h.ctx.media.register("pessoal", m)).toBe(code);
    const ref = await h.ctx.media.lookup(code.slice(1));
    await h.ctx.media.transcribe({ name: "pessoal" }, ref);
    await h.ctx.media.transcribe({ name: "pessoal" }, await h.ctx.media.lookup(code));
    expect(h.stt.calls).toBe(1);
    await expect(h.ctx.media.lookup("#ffffff")).rejects.toThrow();
    await expect(h.ctx.media.save("x", "../fora.txt", Buffer.from("a"))).resolves.not.toContain("..");
  });

  it("ver_midia abre foto, PDF, vídeo e texto", async () => {
    const h = harness();
    const jid = "5511911112222@s.whatsapp.net";
    const items: [string, string, Buffer, string?][] = [
      ["img", "image/png", Buffer.from("png")],
      ["txt", "text/plain", Buffer.from("conteúdo do txt")],
      ["zip", "application/zip", Buffer.from("PK")],
    ];
    if (hasPdf) items.push(["pdf", "application/pdf", tinyPdf("Contrato assinado"), "contrato.pdf"]);
    if (hasFfmpeg && video) items.push(["vid", "video/mp4", video]);
    const c = await connectClient(h.ctx);
    for (const [id, mime, data, fileName] of items) {
      const kind = mime.startsWith("image/") ? "imagem" : mime.startsWith("video/") ? "video" : "documento";
      h.wa.media.set(id, { base64: data.toString("base64"), mimetype: mime, fileName });
      const code = await h.ctx.media.register("pessoal", msg({ id, chatJid: jid, kind, mimetype: mime, fileName }));
      const r = await c.callTool({ name: "ver_midia", arguments: { codigo: code } });
      const t = textOf(r);
      if (id === "img") expect((r as { content: { type: string }[] }).content[1]!.type).toBe("image");
      if (id === "txt") expect(t).toContain("conteúdo do txt");
      if (id === "zip") expect(t).toContain("Não sei mostrar");
      if (id === "pdf") expect(t).toContain("Contrato assinado");
      if (id === "vid") {
        expect(t).toContain("Fala transcrita");
        expect((r as { content: { type: string }[] }).content.filter((x) => x.type === "image").length).toBeGreaterThan(
          0,
        );
      }
    }
  });

  it("base_adicionar aceita PDF em base64", async () => {
    if (!hasPdf) return;
    const h = harness();
    const c = await connectClient(h.ctx);
    const r = await c.callTool({
      name: "base_adicionar",
      arguments: { titulo: "Cardápio", pdf_base64: tinyPdf("Pizza margherita 45 reais").toString("base64") },
    });
    expect(textOf(r)).toMatch(/d-[0-9a-f]+/);
    expect((await h.ctx.knowledge.search("margherita"))[0]!.text).toContain("45 reais");
  });
});

describe("agendador", () => {
  it("roda os contextos e o gancho extra, sem se sobrepor", async () => {
    const h = harness();
    let extra = 0;
    const s = new Scheduler(
      async () => [h.ctx],
      async () => {
        extra++;
      },
    );
    await s.tick();
    await s.tick();
    expect(extra).toBe(2);
    s.start(60_000);
    s.start(60_000);
    s.stop();
    const broken = new Scheduler(async () => {
      throw new Error("falhou");
    });
    await expect(broken.tick()).resolves.toBeUndefined();
  });
});
