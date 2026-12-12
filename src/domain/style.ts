/**
 * Perfil de estilo de escrita, calculado SÓ a partir das mensagens que o
 * próprio usuário enviou. Nada de texto é guardado: só estatísticas e as
 * expressões mais frequentes (saudações, despedidas, risadas, abreviações).
 */
export interface StyleProfile {
  amostras: number;
  tamanhoMedio: number;
  tamanhoMediano: number;
  taxaEmoji: number;
  emojisFavoritos: string[];
  saudacoes: string[];
  despedidas: string[];
  risada: string | null;
  abreviacoes: string[];
  taxaPontoFinal: number;
  taxaExclamacao: number;
  taxaInterrogacao: number;
  usaReticencias: boolean;
  taxaComecaMaiuscula: number;
  taxaTudoMinusculo: number;
  atualizadoEm: string;
}

const EMOJI_RE = /\p{Extended_Pictographic}/gu;
const GREETINGS = [
  "oi",
  "oii",
  "oie",
  "ola",
  "olá",
  "opa",
  "eai",
  "e ai",
  "e aí",
  "eae",
  "fala",
  "salve",
  "bom dia",
  "boa tarde",
  "boa noite",
  "hey",
  "hello",
];
const CLOSERS = [
  "abs",
  "abraço",
  "abraços",
  "bjs",
  "beijos",
  "bj",
  "valeu",
  "vlw",
  "tmj",
  "flw",
  "falou",
  "até mais",
  "ate mais",
  "até logo",
  "obrigado",
  "obrigada",
  "obg",
  "brigado",
  "brigada",
  "fui",
];
const ABBREVIATIONS = [
  "vc",
  "vcs",
  "tb",
  "tbm",
  "pq",
  "q",
  "blz",
  "msg",
  "obg",
  "vlw",
  "td",
  "hj",
  "cmg",
  "ctg",
  "mt",
  "mto",
  "nd",
  "ngm",
  "qnd",
  "qdo",
  "agr",
  "dps",
  "fds",
  "pfv",
  "pfvr",
  "sdd",
  "tmj",
  "bjs",
  "abs",
  "n",
  "ss",
  "kd",
  "aq",
  "vdd",
];
const LAUGH_RE = /\b(k{3,}|(?:ha){2,}h?|(?:he){2,}|rs(?:rs)+|kkk+)\b/i;

function lowerWords(s: string): string[] {
  return s
    .toLowerCase()
    .replace(EMOJI_RE, " ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

function topN(counts: Map<string, number>, n: number, min = 2): string[] {
  return [...counts.entries()]
    .filter(([, c]) => c >= min)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}

function inc(m: Map<string, number>, k: string) {
  m.set(k, (m.get(k) ?? 0) + 1);
}

export function analyzeStyle(messages: string[], now = new Date()): StyleProfile {
  const texts = messages.map((m) => m.trim()).filter((m) => m.length > 0 && m.length < 2000);
  const n = texts.length || 1;
  const lengths = texts.map((t) => t.length).sort((a, b) => a - b);
  const emojiCounts = new Map<string, number>();
  const greetCounts = new Map<string, number>();
  const closeCounts = new Map<string, number>();
  const abbrCounts = new Map<string, number>();
  const laughCounts = new Map<string, number>();
  let withEmoji = 0,
    period = 0,
    excl = 0,
    quest = 0,
    ellipsis = 0,
    upperStart = 0,
    allLower = 0;

  for (const t of texts) {
    const emojis = t.match(EMOJI_RE) ?? [];
    if (emojis.length) withEmoji++;
    emojis.forEach((e) => inc(emojiCounts, e));
    const words = lowerWords(t);
    const head = words.slice(0, 2).join(" ");
    for (const g of GREETINGS) {
      if (head === g || words[0] === g) {
        inc(greetCounts, g);
        break;
      }
    }
    const tail = words.slice(-2).join(" ");
    for (const c of CLOSERS) {
      if (tail === c || words[words.length - 1] === c) {
        inc(closeCounts, c);
        break;
      }
    }
    for (const w of new Set(words)) if (ABBREVIATIONS.includes(w)) inc(abbrCounts, w);
    const laugh = LAUGH_RE.exec(t);
    if (laugh) {
      const form = laugh[1]!.toLowerCase();
      const key = /^k+$/.test(form) ? "k".repeat(Math.min(Math.max(form.length, 3), 6)) : form;
      inc(laughCounts, key);
    }
    const stripped = t.replace(EMOJI_RE, "").trim();
    if (/\.$/.test(stripped) && !/\.\.\.$|…$/.test(stripped)) period++;
    if (/!/.test(t)) excl++;
    if (/\?/.test(t)) quest++;
    if (/\.\.\.|…/.test(t)) ellipsis++;
    const firstLetter = stripped.match(/\p{L}/u)?.[0];
    if (firstLetter && firstLetter === firstLetter.toUpperCase()) upperStart++;
    if (stripped === stripped.toLowerCase() && /\p{L}/u.test(stripped)) allLower++;
  }

  const r = (x: number) => Math.round((x / n) * 100) / 100;
  const total = lengths.reduce((a, b) => a + b, 0);
  return {
    amostras: texts.length,
    tamanhoMedio: texts.length ? Math.round(total / texts.length) : 0,
    tamanhoMediano: lengths.length ? lengths[Math.floor(lengths.length / 2)]! : 0,
    taxaEmoji: r(withEmoji),
    emojisFavoritos: topN(emojiCounts, 5),
    saudacoes: topN(greetCounts, 3),
    despedidas: topN(closeCounts, 3),
    risada: topN(laughCounts, 1, 1)[0] ?? null,
    abreviacoes: topN(abbrCounts, 8),
    taxaPontoFinal: r(period),
    taxaExclamacao: r(excl),
    taxaInterrogacao: r(quest),
    usaReticencias: ellipsis / n >= 0.1,
    taxaComecaMaiuscula: r(upperStart),
    taxaTudoMinusculo: r(allLower),
    atualizadoEm: now.toISOString(),
  };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Guia em português para quem for escrever no lugar do usuário. */
export function describeStyle(p: StyleProfile): string {
  if (p.amostras < 5) {
    return "Ainda não há mensagens suficientes para aprender o estilo. Use aprender_meu_estilo.";
  }
  const lines: string[] = [];
  const size = p.tamanhoMediano <= 40 ? "bem curtas" : p.tamanhoMediano <= 100 ? "curtas a médias" : "mais longas";
  lines.push(`Mensagens ${size} (mediana de ${p.tamanhoMediano} caracteres, média ${p.tamanhoMedio}).`);
  if (p.taxaTudoMinusculo >= 0.5) lines.push(`Escreve quase tudo em minúsculas (${pct(p.taxaTudoMinusculo)}).`);
  else if (p.taxaComecaMaiuscula >= 0.7) lines.push("Começa as frases com letra maiúscula.");
  if (p.taxaPontoFinal < 0.2) lines.push("Quase nunca põe ponto final.");
  else if (p.taxaPontoFinal > 0.6) lines.push("Costuma terminar com ponto final.");
  if (p.taxaExclamacao >= 0.25) lines.push("Usa bastante exclamação.");
  if (p.usaReticencias) lines.push("Usa reticências com frequência.");
  if (p.taxaEmoji >= 0.3) {
    lines.push(
      `Usa emoji em ${pct(p.taxaEmoji)} das mensagens. Favoritos: ${p.emojisFavoritos.join(" ") || "variados"}.`,
    );
  } else if (p.taxaEmoji > 0.05) {
    lines.push(
      `Emoji de vez em quando (${pct(p.taxaEmoji)}). ${p.emojisFavoritos.length ? `Prefere ${p.emojisFavoritos.slice(0, 3).join(" ")}.` : ""}`.trim(),
    );
  } else lines.push("Quase não usa emoji.");
  if (p.saudacoes.length) lines.push(`Saudações típicas: ${p.saudacoes.map((s) => `"${s}"`).join(", ")}.`);
  if (p.despedidas.length) lines.push(`Despedidas típicas: ${p.despedidas.map((s) => `"${s}"`).join(", ")}.`);
  if (p.risada) lines.push(`Risada: "${p.risada}".`);
  if (p.abreviacoes.length) lines.push(`Abreviações que usa: ${p.abreviacoes.join(", ")}.`);
  return lines.join("\n");
}
