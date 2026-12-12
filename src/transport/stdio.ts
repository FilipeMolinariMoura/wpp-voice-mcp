import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { AppContext } from "../context.js";
import { buildServer } from "../server.js";

export async function startStdio(ctx: AppContext): Promise<() => Promise<void>> {
  const server = buildServer(ctx);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  return () => server.close();
}
