/**
 * Telefones no formato que o WhatsApp entende: só dígitos, com DDI.
 * Foco no Brasil (DDI 55), aceitando também números de outros países com DDI.
 */
const DDDS_BR = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48,
  49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89,
  91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

export function isGroupJid(jid: string): boolean {
  return jid.endsWith("@g.us");
}

export function jidToPhone(jid: string): string {
  return jid.split("@")[0]!.split(":")[0]!.replace(/\D/g, "");
}

/** Devolve o número normalizado (só dígitos, com DDI) ou null se não der para entender. */
export function normalizePhone(input: string): string | null {
  const raw = input.trim();
  if (raw.includes("@")) {
    if (isGroupJid(raw)) return null;
    return normalizePhone(jidToPhone(raw));
  }
  const hadPlus = raw.startsWith("+");
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (!hadPlus && d.startsWith("0") && (d.length === 11 || d.length === 12)) d = d.slice(1); // 0 + DDD
  if (!hadPlus && (d.length === 10 || d.length === 11) && DDDS_BR.has(Number(d.slice(0, 2)))) {
    d = "55" + d;
  }
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) {
    return DDDS_BR.has(Number(d.slice(2, 4))) ? d : null;
  }
  if (d.startsWith("55")) return null;
  return d.length >= 8 && d.length <= 15 ? d : null;
}

/**
 * Celulares brasileiros antigos aparecem no WhatsApp sem o nono dígito.
 * Para comparar dois números, gere as duas formas.
 */
export function phoneVariants(phone: string): string[] {
  const d = phone.replace(/\D/g, "");
  if (!d.startsWith("55")) return [d];
  if (d.length === 13 && d[4] === "9") return [d, d.slice(0, 4) + d.slice(5)];
  if (d.length === 12 && /[6-9]/.test(d[4]!)) return [d, d.slice(0, 4) + "9" + d.slice(4)];
  return [d];
}

export function samePhone(a: string, b: string): boolean {
  const va = phoneVariants(a);
  return phoneVariants(b).some((x) => va.includes(x));
}

export function toJid(phoneOrJid: string): string {
  if (phoneOrJid.includes("@")) return phoneOrJid;
  return `${phoneOrJid.replace(/\D/g, "")}@s.whatsapp.net`;
}

/** +55 (11) 98765-4321 para mostrar ao usuário. */
export function formatPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  if (d.startsWith("55") && d.length === 13) return `+55 (${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`;
  if (d.startsWith("55") && d.length === 12) return `+55 (${d.slice(2, 4)}) ${d.slice(4, 8)}-${d.slice(8)}`;
  return `+${d}`;
}

export function looksLikePhone(input: string): boolean {
  const digits = input.replace(/\D/g, "");
  return digits.length >= 8 && /^[\d\s()+\-.]+$/.test(input.trim());
}
