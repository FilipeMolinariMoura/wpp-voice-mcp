#!/usr/bin/env node
import { existsSync } from "node:fs";
import { loadConfig } from "./config.js";
import { log, setLogLevel } from "./logger.js";
import { Runtime } from "./runtime.js";
import { Scheduler } from "./services/scheduler.js";
import { startStdio } from "./transport/stdio.js";
import { createHttpServer } from "./transport/http.js";
import { VERSION } from "./server.js";

/** Lê o .env da pasta atual (ou WVM_ENV_FILE), sem sobrescrever o que já veio do ambiente. */
function loadDotEnv(): void {
  const file = process.env.WVM_ENV_FILE ?? ".env";
  if (typeof process.loadEnvFile === "function" && existsSync(file)) process.loadEnvFile(file);
}

async function main(): Promise<void> {
  loadDotEnv();
  const env = { ...process.env };
  if (process.argv.includes("--http")) env.MCP_TRANSPORT = "http";
  if (process.argv.includes("--version")) {
    process.stdout.write(`${VERSION}\n`);
    return;
  }
  const config = loadConfig(env);
  setLogLevel(config.LOG_LEVEL);
  const rt = new Runtime(config);
  const scheduler = new Scheduler(
    () => rt.activeContexts(),
    rt.provisioning ? async () => void (await rt.provisioning!.checkPendingConnections()) : undefined,
  );
  scheduler.start(30_000);

  let stop: () => Promise<void>;
  if (config.MCP_TRANSPORT === "stdio") {
    stop = await startStdio(rt.localContext());
    log.info("whatsapp-voice-mcp no ar (stdio)", { versao: VERSION });
  } else {
    const server = createHttpServer(rt);
    await new Promise<void>((r) => server.listen(config.PORT, config.HOST, r));
    log.info("whatsapp-voice-mcp no ar (http)", { versao: VERSION, porta: config.PORT, modo: config.MODE });
    stop = () =>
      new Promise<void>((r) => {
        server.close(() => r());
        server.closeIdleConnections();
      });
  }

  let closing = false;
  const shutdown = (signal: string) => {
    if (closing) return;
    closing = true;
    log.info("desligando", { sinal: signal });
    scheduler.stop();
    const force = setTimeout(() => process.exit(0), 10_000);
    force.unref();
    void stop().finally(() => process.exit(0));
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err) => {
  process.stderr.write(`${(err as Error).message}\n`);
  process.exit(1);
});
