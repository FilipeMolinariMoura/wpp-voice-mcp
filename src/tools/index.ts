import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AppContext } from "../context.js";
import { registerWhatsAppTools } from "./whatsapp.js";
import { registerSendTools } from "./send.js";
import { registerProfileTools } from "./profile.js";
import { registerVoiceTools } from "./voice.js";
import { registerAgendaTools } from "./agenda.js";
import { registerKnowledgeTools } from "./knowledge.js";
import { registerAttendantTools } from "./attendant.js";
import { registerMediaGenTools } from "./media-gen.js";

export interface ToolOptions {
  sleep?: (ms: number) => Promise<void>;
}

export function registerAllTools(server: McpServer, ctx: AppContext, opts: ToolOptions = {}): void {
  registerWhatsAppTools(server, ctx);
  registerSendTools(server, ctx);
  registerProfileTools(server, ctx);
  registerVoiceTools(server, ctx);
  registerAgendaTools(server, ctx);
  registerKnowledgeTools(server, ctx);
  registerAttendantTools(server, ctx);
  registerMediaGenTools(server, ctx, opts);
}
