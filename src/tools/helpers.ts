import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult, ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import type { z } from "zod";
import { ProviderError, UserFacingError } from "../errors.js";
import { log } from "../logger.js";

export type ToolResult = CallToolResult;
export type Content = CallToolResult["content"][number];

export function text(s: string): ToolResult {
  return { content: [{ type: "text", text: s }] };
}

export function errorResult(err: unknown, tool: string): ToolResult {
  let msg: string;
  if (err instanceof UserFacingError) msg = err.message;
  else if (err instanceof ProviderError) {
    msg =
      err.status === 401 || err.status === 403
        ? `${err.provider} recusou a chave de acesso. Confira a configuração.`
        : err.status === 0
          ? `${err.provider} não respondeu (${err.message.split(": ").pop()}). Tente de novo em instantes.`
          : `${err.provider} deu erro (${err.status}). Tente de novo em instantes.`;
    log.warn("erro de provedor", { tool, provider: err.provider, status: err.status });
  } else {
    msg = `Algo deu errado: ${(err as Error)?.message ?? String(err)}`;
    log.error("erro na ferramenta", { tool, erro: (err as Error)?.message });
  }
  return { isError: true, content: [{ type: "text", text: msg }] };
}

export const READ: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
};
export const READ_LOCAL: ToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};
export const WRITE_LOCAL: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
};
export const WRITE_REMOTE: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: true,
};
export const SENDS: ToolAnnotations = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: true,
};

export interface ToolDef<S extends z.ZodRawShape> {
  title: string;
  description: string;
  input: S;
  annotations: ToolAnnotations;
}

/** Registra uma ferramenta com tratamento de erro padronizado (mensagem amigável em português). */
export function defineTool<S extends z.ZodRawShape>(
  server: McpServer,
  name: string,
  def: ToolDef<S>,
  handler: (args: z.infer<z.ZodObject<S>>) => Promise<ToolResult | string>,
): void {
  const cb = async (args: unknown): Promise<ToolResult> => {
    try {
      const r = await handler(args as z.infer<z.ZodObject<S>>);
      return typeof r === "string" ? text(r) : r;
    } catch (err) {
      return errorResult(err, name);
    }
  };
  (server.registerTool as unknown as (n: string, c: unknown, cb: (a: unknown) => Promise<ToolResult>) => void)(
    name,
    {
      title: def.title,
      description: def.description,
      inputSchema: def.input,
      annotations: { title: def.title, ...def.annotations },
    },
    cb,
  );
}
