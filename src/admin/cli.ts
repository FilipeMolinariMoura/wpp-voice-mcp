#!/usr/bin/env node
/**
 * Painel de linha de comando do operador (modo hospedado).
 *   npm run admin -- listar
 *   npm run admin -- criar-cliente --nome "Ana" --telefone 11999999999 [--email a@b.com]
 *   npm run admin -- criar-instancia <id>
 *   npm run admin -- codigo-pareamento <id> [telefone]
 *   npm run admin -- ativar <id>
 *   npm run admin -- suspender <id> [motivo]
 *   npm run admin -- desativar <id> [motivo]
 *   npm run admin -- ver <id>
 * Nada aqui roda sozinho: é você quem chama. Mensagens saem só com --enviar.
 */
import { existsSync } from "node:fs";
import { loadConfig } from "../config.js";
import { setLogLevel } from "../logger.js";
import { Runtime } from "../runtime.js";
import { formatPhone } from "../domain/phone.js";
import type { Providers } from "../context.js";

function arg(args: string[], name: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}

export async function runAdmin(
  argv: string[],
  out: (s: string) => void = (s) => process.stdout.write(s + "\n"),
  providers?: Providers,
): Promise<number> {
  const [cmd, ...rest] = argv;
  const env = { ...process.env, MCP_TRANSPORT: "http", MODE: "hosted" };
  const config = loadConfig(env);
  setLogLevel("warn");
  const rt = new Runtime(config, providers);
  const tenants = rt.tenants!;
  const prov = rt.provisioning!;
  const id = rest.find((a) => !a.startsWith("--"));
  const enviar = rest.includes("--enviar");

  switch (cmd) {
    case "listar": {
      const all = await tenants.list();
      if (!all.length) out("Nenhum cliente ainda.");
      for (const t of all) {
        out(
          `${t.id}\t${t.estado}\t${t.nome ?? "-"}\t${t.telefone ? formatPhone(t.telefone) : "-"}\t${t.instancia ?? "sem instância"}`,
        );
      }
      return 0;
    }
    case "ver": {
      if (!id) throw new Error("Informe o id do cliente.");
      const t = await tenants.get(id);
      const { tokenHash, webhookSegredo, instanciaToken, ...safe } = t;
      out(
        JSON.stringify(
          {
            ...safe,
            temToken: Boolean(tokenHash),
            temWebhook: Boolean(webhookSegredo),
            temTokenInstancia: Boolean(instanciaToken),
          },
          null,
          2,
        ),
      );
      return 0;
    }
    case "criar-cliente": {
      const t = await tenants.create(
        { nome: arg(rest, "nome"), telefone: arg(rest, "telefone"), email: arg(rest, "email") },
        "criado manualmente pelo operador",
      );
      const t2 = await tenants.transition(t.id, "aguardando_instancia", "aguardando criação da instância");
      out(`Cliente criado: ${t2.id} (${t2.estado}). Próximo passo: criar-instancia ${t2.id}`);
      return 0;
    }
    case "criar-instancia": {
      if (!id) throw new Error("Informe o id do cliente.");
      const r = await prov.createInstance(id);
      out(`Instância ${r.tenant.instancia} criada. Estado: ${r.tenant.estado}.`);
      out(
        r.codigo
          ? `Código de pareamento: ${r.codigo}`
          : "Sem código (sem telefone?). Use codigo-pareamento <id> <telefone>.",
      );
      out("\nMensagem de boas-vindas:\n" + r.mensagem);
      if (enviar)
        out(
          (await prov.messageClient(r.tenant, r.mensagem))
            ? "\n(enviada ao cliente)"
            : "\n(não consegui enviar: confira ADMIN_INSTANCE)",
        );
      return 0;
    }
    case "codigo-pareamento": {
      if (!id) throw new Error("Informe o id do cliente.");
      const phone = rest.filter((a) => !a.startsWith("--"))[1];
      const r = await prov.pairingCode(id, phone);
      out(r.codigo ? `Código de pareamento: ${r.codigo}` : "A Evolution não devolveu código (tente com o telefone).");
      out("\nMensagem:\n" + r.mensagem);
      if (enviar)
        out((await prov.messageClient(r.tenant, r.mensagem)) ? "\n(enviada ao cliente)" : "\n(não consegui enviar)");
      return 0;
    }
    case "ativar": {
      if (!id) throw new Error("Informe o id do cliente.");
      const r = await prov.activate(id);
      out(`Cliente ${r.tenant.id} ativo.`);
      out(`URL do conector (mostrada uma única vez, guarde com cuidado):\n${r.url}`);
      out("\nMensagem para o cliente:\n" + r.mensagem);
      if (enviar)
        out((await prov.messageClient(r.tenant, r.mensagem)) ? "\n(enviada ao cliente)" : "\n(não consegui enviar)");
      return 0;
    }
    case "suspender":
    case "desativar": {
      if (!id) throw new Error("Informe o id do cliente.");
      const motivo = rest.filter((a) => !a.startsWith("--"))[1] ?? "pelo operador";
      const t = await tenants.transition(id, cmd === "suspender" ? "suspenso" : "desativado", motivo);
      out(`Cliente ${t.id}: ${t.estado}.`);
      return 0;
    }
    default:
      out(
        "Comandos: listar | ver <id> | criar-cliente --nome --telefone [--email] | criar-instancia <id> [--enviar] | codigo-pareamento <id> [telefone] [--enviar] | ativar <id> [--enviar] | suspender <id> [motivo] | desativar <id> [motivo]",
      );
      return cmd ? 1 : 0;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const envFile = process.env.WVM_ENV_FILE ?? ".env";
  if (typeof process.loadEnvFile === "function" && existsSync(envFile)) process.loadEnvFile(envFile);
  runAdmin(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((err) => {
      process.stderr.write(`Erro: ${(err as Error).message}\n`);
      process.exit(1);
    });
}
