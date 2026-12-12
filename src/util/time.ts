/**
 * Datas no fuso do usuário (padrão America/Sao_Paulo) sem dependência externa.
 * Entrada aceita: ISO com fuso ("2026-12-15T14:30:00-03:00", "...Z") ou hora local
 * sem fuso ("2026-12-15T14:30", "2026-12-15 14:30"), que é lida no fuso informado.
 */
function offsetMs(utcMs: number, tz: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const p = Object.fromEntries(dtf.formatToParts(new Date(utcMs)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!);
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

export function parseDateTime(input: string, tz: string): Date {
  const s = input.trim();
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s)) {
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) throw new Error(`Data inválida: "${input}"`);
    return d;
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
  if (!m) throw new Error(`Data inválida: "${input}". Use o formato 2026-12-15T14:30.`);
  const [, y, mo, d, h = "00", mi = "00", se = "00"] = m;
  const wall = Date.UTC(+y!, +mo! - 1, +d!, +h, +mi, +se);
  let utc = wall - offsetMs(wall, tz);
  utc = wall - offsetMs(utc, tz);
  const out = new Date(utc);
  if (Number.isNaN(out.getTime())) throw new Error(`Data inválida: "${input}"`);
  return out;
}

export function formatDateTime(date: Date, tz: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: tz,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatTime(date: Date, tz: string): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(date);
}

/** Partes da data no fuso: dia da semana (0=domingo), hora e minuto. */
export function localParts(date: Date, tz: string): { weekday: number; hour: number; minute: number; ymd: string } {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  const p = Object.fromEntries(dtf.formatToParts(date).map((x) => [x.type, x.value]));
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return {
    weekday: days.indexOf(p.weekday!),
    hour: Number(p.hour),
    minute: Number(p.minute),
    ymd: `${p.year}-${p.month}-${p.day}`,
  };
}

/** "2026-12" no fuso informado: a chave do mês de consumo. */
export function monthKey(date: Date, tz: string): string {
  return localParts(date, tz).ymd.slice(0, 7);
}
