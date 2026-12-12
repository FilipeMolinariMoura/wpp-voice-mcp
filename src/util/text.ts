/** Normalização de texto em português: minúsculas, sem acento, espaços simples. */
export function normalize(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

const STOPWORDS = new Set(
  (
    "a o as os um uma uns umas de do da dos das no na nos nas em por para pra pro com sem e ou que " +
    "se ao aos à às é ser foi sao são tem ter mais menos muito muita como qual quais quando onde " +
    "eu voce voces vc ele ela eles elas nos nós me te lhe isso isto esse essa este esta aquele aquela " +
    "meu minha seu sua nosso nossa ja já nao não sim tambem também so só mas ate até sobre entre"
  ).split(" "),
);

/** Radical simples (inspirado no RSLP): tira plural, terminações verbais comuns e a vogal final. */
const SUFFIXES = [
  "amente",
  "mente",
  "amos",
  "emos",
  "imos",
  "ando",
  "endo",
  "indo",
  "ados",
  "adas",
  "idos",
  "idas",
  "ado",
  "ada",
  "ido",
  "ida",
  "amo",
  "emo",
  "imo",
  "ar",
  "er",
  "ir",
  "am",
  "em",
];

export function stem(word: string): string {
  let w = word;
  if (w.length > 5 && w.endsWith("coes")) w = w.slice(0, -4) + "cao";
  else if (w.length > 4 && (w.endsWith("oes") || w.endsWith("aes"))) w = w.slice(0, -3) + "ao";
  else if (w.length > 4 && w.endsWith("res")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  for (const suf of SUFFIXES) {
    if (w.endsWith(suf) && w.length - suf.length >= 4) {
      w = w.slice(0, -suf.length);
      break;
    }
  }
  if (w.length > 4 && /[aeo]$/.test(w)) w = w.slice(0, -1);
  return w;
}

export function tokenize(s: string): string[] {
  return normalize(s)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
    .map(stem);
}

/** Corta texto longo sem quebrar no meio da palavra. */
export function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const sp = cut.lastIndexOf(" ");
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut) + "…";
}

/** HTML para texto corrido: tira script/style e tags, decodifica entidades básicas. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}

/** Quebra um texto em pedaços de ~maxChars respeitando parágrafos e frases. */
export function chunkText(text: string, maxChars = 900): string[] {
  const paras = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let cur = "";
  const push = () => {
    if (cur.trim()) chunks.push(cur.trim());
    cur = "";
  };
  for (const p of paras) {
    if (p.length > maxChars) {
      push();
      const sentences = p.split(/(?<=[.!?])\s+/);
      for (const s of sentences) {
        if ((cur + " " + s).length > maxChars) push();
        cur = cur ? `${cur} ${s}` : s;
        while (cur.length > maxChars) {
          chunks.push(cur.slice(0, maxChars));
          cur = cur.slice(maxChars);
        }
      }
      push();
    } else {
      if ((cur + "\n\n" + p).length > maxChars) push();
      cur = cur ? `${cur}\n\n${p}` : p;
    }
  }
  push();
  return chunks;
}
