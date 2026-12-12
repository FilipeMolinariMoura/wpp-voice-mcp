/**
 * Log estruturado em JSON, sempre no stderr: no modo stdio, o stdout é do
 * protocolo MCP e não pode receber nada além dele.
 * Campos sensíveis (texto de mensagem, tokens) nunca entram no log.
 */
type Level = "debug" | "info" | "warn" | "error";
const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

let threshold: Level = "info";
export function setLogLevel(level: Level): void {
  threshold = level;
}

function emit(level: Level, msg: string, fields?: Record<string, unknown>): void {
  if (order[level] < order[threshold]) return;
  const line = { t: new Date().toISOString(), level, msg, ...fields };
  process.stderr.write(JSON.stringify(line) + "\n");
}

export const log = {
  debug: (msg: string, f?: Record<string, unknown>) => emit("debug", msg, f),
  info: (msg: string, f?: Record<string, unknown>) => emit("info", msg, f),
  warn: (msg: string, f?: Record<string, unknown>) => emit("warn", msg, f),
  error: (msg: string, f?: Record<string, unknown>) => emit("error", msg, f),
};

/** Mostra só o fim de um telefone: 5511987654321 -> •••••••••4321 */
export function maskPhone(phone: string): string {
  const d = phone.replace(/\D/g, "");
  return d.length <= 4 ? d : "•".repeat(d.length - 4) + d.slice(-4);
}
