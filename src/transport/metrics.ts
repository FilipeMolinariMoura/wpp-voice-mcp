/** Métricas no formato texto do Prometheus, sem dependência. */
const counters = new Map<string, Map<string, number>>();
const help: Record<string, string> = {
  wvm_http_requests_total: "Requisições HTTP por rota e status",
  wvm_mcp_requests_total: "Chamadas MCP recebidas",
  wvm_webhook_messages_total: "Mensagens recebidas pelo webhook, por resultado",
  wvm_provisioning_events_total: "Eventos de provisionamento, por ação",
};

export function inc(name: string, labels: Record<string, string> = {}, by = 1): void {
  const key = Object.entries(labels)
    .map(([k, v]) => `${k}="${v.replace(/["\\\n]/g, "_")}"`)
    .join(",");
  const m = counters.get(name) ?? new Map<string, number>();
  m.set(key, (m.get(key) ?? 0) + by);
  counters.set(name, m);
}

export function render(extra: Record<string, number> = {}): string {
  const lines: string[] = [];
  for (const [name, m] of counters) {
    lines.push(`# HELP ${name} ${help[name] ?? name}`, `# TYPE ${name} counter`);
    for (const [k, v] of m) lines.push(`${name}${k ? `{${k}}` : ""} ${v}`);
  }
  lines.push(
    "# HELP wvm_uptime_seconds Tempo no ar",
    "# TYPE wvm_uptime_seconds gauge",
    `wvm_uptime_seconds ${Math.round(process.uptime())}`,
  );
  const mem = process.memoryUsage();
  lines.push("# TYPE wvm_memory_rss_bytes gauge", `wvm_memory_rss_bytes ${mem.rss}`);
  for (const [k, v] of Object.entries(extra)) lines.push(`# TYPE ${k} gauge`, `${k} ${v}`);
  return lines.join("\n") + "\n";
}

export function resetMetrics(): void {
  counters.clear();
}
