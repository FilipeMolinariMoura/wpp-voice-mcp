import type { AppContext } from "../context.js";
import type { NumberEntry } from "../services/numbers.js";
import { ref } from "../services/numbers.js";
import { resolveRecipient, describeRecipient, type Candidate, type Recipient } from "../domain/recipients.js";
import { samePhone } from "../domain/phone.js";
import { UserFacingError } from "../errors.js";
import type { Draft } from "../services/outbox.js";
import { formatDateTime, formatTime } from "../util/time.js";
import { truncate } from "../util/text.js";
import type { SendReport } from "../services/sender.js";

const cache = new Map<string, { at: number; list: Candidate[] }>();

/** Contatos + conversas (inclui grupos), com cache de 2 minutos. */
export async function candidates(ctx: AppContext, entry: NumberEntry, fresh = false): Promise<Candidate[]> {
  const key = `${ctx.tenantId}:${entry.instancia}`;
  const hit = cache.get(key);
  if (!fresh && hit && Date.now() - hit.at < 120_000) return hit.list;
  const inst = ref(entry);
  const [contacts, chats] = await Promise.all([
    ctx.providers.wa.findContacts(inst).catch(() => []),
    ctx.providers.wa.listChats(inst, 300).catch(() => []),
  ]);
  const map = new Map<string, Candidate>();
  for (const c of chats) map.set(c.jid, { jid: c.jid, name: c.name, isGroup: c.isGroup });
  for (const c of contacts) {
    const prev = map.get(c.jid);
    map.set(c.jid, { jid: c.jid, name: c.name ?? prev?.name, isGroup: prev?.isGroup });
  }
  const list = [...map.values()];
  cache.set(key, { at: Date.now(), list });
  return list;
}

export function clearCandidateCache(): void {
  cache.clear();
}

/** Resolve o destinatário ou explica o que falta (inclusive as opções, se houver mais de uma pessoa). */
export async function resolveOne(ctx: AppContext, entry: NumberEntry, query: string): Promise<Recipient> {
  const owner = ctx.numbers.owner(entry);
  const r = resolveRecipient(query, await candidates(ctx, entry), owner);
  if (r.kind === "ok") return r.recipient;
  if (r.kind === "ambiguous") {
    throw new UserFacingError(
      `Achei mais de uma pessoa para "${query}". Pergunte ao usuário qual delas e repita com o telefone:\n` +
        r.options.map((o, i) => `${i + 1}. ${describeRecipient(o)}`).join("\n"),
      "ambiguo",
    );
  }
  throw new UserFacingError(r.reason, "nao_encontrado");
}

/** Listas de permitidos e bloqueados (ALLOWED_RECIPIENTS / BLOCKED_RECIPIENTS). */
export function guardRecipient(ctx: AppContext, r: Recipient): void {
  if (r.isOwner) return;
  const { allowedRecipients: allow, blockedRecipients: block } = ctx.config;
  if (r.phone && block.some((b) => samePhone(b, r.phone!))) {
    throw new UserFacingError(`${describeRecipient(r)} está na lista de bloqueados para envio.`, "bloqueado");
  }
  if (allow.length && !(r.phone && allow.some((a) => samePhone(a, r.phone!)))) {
    throw new UserFacingError(
      `${describeRecipient(r)} não está na lista de destinatários permitidos (ALLOWED_RECIPIENTS).`,
      "nao_permitido",
    );
  }
}

export function describeDraft(d: Draft, tz: string, full = true): string {
  const head = `Rascunho ${d.id} · ${d.tipo}${d.origem !== "assistente" ? ` (do ${d.origem})` : ""} · ${d.status}`;
  const lines = [head];
  if (d.agendadoPara)
    lines.push(
      `Agendado para: ${formatDateTime(new Date(d.agendadoPara), tz)}${d.motivoAgendamento ? ` (${d.motivoAgendamento})` : ""}`,
    );
  else if (d.status === "pendente") lines.push(`Vale até ${formatTime(new Date(d.expiraEm), tz)}.`);
  const items = full ? d.itens : d.itens.slice(0, 3);
  for (const it of items) {
    lines.push(`Para: ${describeRecipient(it.para)}${it.status !== "pendente" ? ` [${it.status}]` : ""}`);
    if (it.formato === "texto") lines.push(`Texto: «${full ? it.texto : truncate(it.texto ?? "", 160)}»`);
    if (it.formato === "audio")
      lines.push(
        `Áudio (com a voz${it.voz ? ` ${it.voz}` : " padrão"}) dizendo: «${full ? it.texto : truncate(it.texto ?? "", 160)}»`,
      );
    if (it.formato === "arquivo")
      lines.push(
        `Arquivo: ${it.midia?.nomeArquivo ?? it.midia?.tipo}${it.legenda ? ` · legenda: «${it.legenda}»` : ""}`,
      );
  }
  if (d.itens.length > items.length) lines.push(`… e mais ${d.itens.length - items.length} destinatário(s).`);
  return lines.join("\n");
}

export function describeReport(r: SendReport, tz: string): string {
  const parts = [
    `Rascunho ${r.rascunho}: ${r.enviados} enviado(s)${r.falhas ? `, ${r.falhas} com falha` : ""}${r.pendentes ? `, ${r.pendentes} pendente(s)` : ""}.`,
  ];
  if (r.agendadoPara)
    parts.push(`O resto sai sozinho a partir de ${formatDateTime(new Date(r.agendadoPara), tz)} (${r.motivo}).`);
  else if (r.motivo) parts.push(r.motivo);
  if (r.linhas.length) parts.push(r.linhas.slice(0, 20).join("\n"));
  return parts.join("\n");
}

/** Depois de criar um rascunho: no modo direto envia na hora, senão pede confirmação. */
export async function finishDraft(ctx: AppContext, d: Draft): Promise<string> {
  if (ctx.config.CONFIRMATION_MODE === "direct" && d.itens.length === 1) {
    const r = await ctx.sender.send(d.id);
    return describeReport(r, ctx.config.TZ);
  }
  return `${describeDraft(d, ctx.config.TZ)}\n\nMostre isso ao usuário. Só depois que ele disser que pode mandar, chame confirmar_envio com rascunho "${d.id}".`;
}
