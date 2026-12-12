import { normalize } from "../util/text.js";
import { formatPhone, isGroupJid, jidToPhone, looksLikePhone, normalizePhone, samePhone, toJid } from "./phone.js";

export interface Candidate {
  jid: string;
  name?: string;
  isGroup?: boolean;
}

export interface Recipient {
  jid: string;
  phone?: string;
  name: string;
  isGroup: boolean;
  isOwner?: boolean;
}

export type Resolution =
  | { kind: "ok"; recipient: Recipient }
  | { kind: "ambiguous"; options: Recipient[] }
  | { kind: "not_found"; reason: string };

const SELF_WORDS = new Set(["eu", "mim", "para mim", "pra mim", "eu mesmo", "eu mesma", "meu numero", "meu whatsapp"]);

export function toRecipient(c: Candidate): Recipient {
  const group = c.isGroup ?? isGroupJid(c.jid);
  const phone = group ? undefined : jidToPhone(c.jid);
  return { jid: c.jid, phone, name: c.name?.trim() || (phone ? formatPhone(phone) : c.jid), isGroup: group };
}

export function describeRecipient(r: Recipient): string {
  if (r.isGroup) return `${r.name} (grupo)`;
  return r.phone ? `${r.name} (${formatPhone(r.phone)})` : r.name;
}

/**
 * Resolve "para quem" a partir de um nome, telefone, id de grupo ou "eu".
 * Nome com mais de uma pessoa possível devolve as opções: quem decide é o usuário.
 */
export function resolveRecipient(query: string, candidates: Candidate[], ownerPhone?: string): Resolution {
  const q = query.trim();
  if (!q) return { kind: "not_found", reason: "Diga para quem: nome, telefone ou grupo." };

  if (SELF_WORDS.has(normalize(q))) {
    if (!ownerPhone) {
      return { kind: "not_found", reason: "Não sei o seu número. Defina OWNER_PHONE ou passe o telefone." };
    }
    return {
      kind: "ok",
      recipient: { jid: toJid(ownerPhone), phone: ownerPhone, name: "você mesmo", isGroup: false, isOwner: true },
    };
  }

  if (isGroupJid(q)) {
    const found = candidates.find((c) => c.jid === q);
    return { kind: "ok", recipient: toRecipient(found ?? { jid: q, isGroup: true }) };
  }

  if (looksLikePhone(q) || q.endsWith("@s.whatsapp.net")) {
    const phone = normalizePhone(q);
    if (!phone) return { kind: "not_found", reason: `Não reconheci o telefone "${q}". Use DDD + número.` };
    const known = candidates.find((c) => !isGroupJid(c.jid) && samePhone(jidToPhone(c.jid), phone));
    const r = toRecipient(known ?? { jid: toJid(phone) });
    return { kind: "ok", recipient: { ...r, isOwner: ownerPhone ? samePhone(phone, ownerPhone) : false } };
  }

  const nq = normalize(q);
  const scored: { c: Candidate; score: number }[] = [];
  const seen = new Set<string>();
  for (const c of candidates) {
    if (!c.name || seen.has(c.jid)) continue;
    const n = normalize(c.name);
    let score = 0;
    if (n === nq) score = 3;
    else if (n.split(" ").includes(nq) || n.startsWith(nq + " ")) score = 2;
    else if (n.includes(nq) || nq.split(" ").every((part) => n.includes(part))) score = 1;
    if (score > 0) {
      scored.push({ c, score });
      seen.add(c.jid);
    }
  }
  if (scored.length === 0) {
    return { kind: "not_found", reason: `Não achei "${q}" nos contatos nem nas conversas. Tente o telefone.` };
  }
  const best = Math.max(...scored.map((s) => s.score));
  const top = scored.filter((s) => s.score === best);
  if (top.length === 1) return { kind: "ok", recipient: toRecipient(top[0]!.c) };
  return { kind: "ambiguous", options: top.slice(0, 8).map((s) => toRecipient(s.c)) };
}
