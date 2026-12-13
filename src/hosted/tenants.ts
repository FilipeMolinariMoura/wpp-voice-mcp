import { join } from "node:path";
import { timingSafeEqual } from "node:crypto";
import { JsonStore } from "../util/store.js";
import { randomToken, sha256Hex, shortId } from "../util/ids.js";
import { UserFacingError } from "../errors.js";
import type { Metric } from "../services/usage.js";
import type { Cipher } from "./cipher.js";

export type TenantState = "pago" | "aguardando_instancia" | "aguardando_conexao" | "ativo" | "suspenso" | "desativado";

export interface Tenant {
  id: string;
  nome?: string;
  email?: string;
  telefone?: string;
  estado: TenantState;
  instancia?: string;
  instanciaToken?: string;
  /** SHA-256 do token do conector. O token em si nunca fica guardado. */
  tokenHash?: string;
  tokenCriadoEm?: string;
  /** O link do conector cifrado com o PANEL_SECRET, para o painel mostrar de novo. */
  tokenCifrado?: string;
  webhookSegredo: string;
  assinaturaId?: string;
  clienteId?: string;
  vozId?: string;
  limites?: Partial<Record<Metric, number>>;
  criadoEm: string;
  atualizadoEm: string;
  historico: { em: string; de: TenantState | null; para: TenantState; motivo: string }[];
}

interface TenantData {
  clientes: Tenant[];
}

/** Transições permitidas no fluxo pós-pagamento. */
const ALLOWED: Record<TenantState, TenantState[]> = {
  pago: ["aguardando_instancia", "suspenso", "desativado"],
  aguardando_instancia: ["aguardando_conexao", "suspenso", "desativado"],
  aguardando_conexao: ["ativo", "aguardando_instancia", "suspenso", "desativado"],
  ativo: ["aguardando_conexao", "suspenso", "desativado"],
  suspenso: ["ativo", "aguardando_instancia", "aguardando_conexao", "desativado"],
  desativado: ["aguardando_instancia", "aguardando_conexao", "ativo"],
};

export const STATE_MESSAGE: Record<TenantState, string> = {
  pago: "Seu pagamento foi confirmado e estamos preparando o seu WhatsApp. Você recebe o passo a passo em breve.",
  aguardando_instancia: "Estamos preparando o seu WhatsApp. Você recebe o código de conexão em breve.",
  aguardando_conexao: "Falta conectar o seu WhatsApp: use o código de pareamento que mandamos.",
  ativo: "",
  suspenso:
    "Sua assinatura está com pagamento em aberto, então o conector foi pausado. Regularize e ele volta sozinho.",
  desativado: "Esta assinatura foi cancelada e o conector está desligado. Para voltar, assine de novo.",
};

export class TenantRegistry {
  private readonly store: JsonStore<TenantData>;
  constructor(
    private readonly rootDir: string,
    private readonly clock: () => Date = () => new Date(),
    private readonly cipher?: Cipher,
  ) {
    this.store = new JsonStore<TenantData>(join(rootDir, "hosted", "clientes.json"), () => ({ clientes: [] }));
  }

  dataDir(id: string): string {
    if (!/^[a-z0-9-]+$/.test(id)) throw new Error("id de cliente inválido");
    return join(this.rootDir, "clientes", id);
  }

  async list(): Promise<Tenant[]> {
    return (await this.store.read()).clientes;
  }

  async get(id: string): Promise<Tenant> {
    const t = (await this.list()).find((x) => x.id === id);
    if (!t) throw new UserFacingError(`Cliente ${id} não encontrado.`, "cliente_inexistente");
    return t;
  }

  async findBySubscription(assinaturaId?: string | null, clienteId?: string | null): Promise<Tenant | undefined> {
    const all = await this.list();
    return all.find(
      (t) => (assinaturaId && t.assinaturaId === assinaturaId) || (clienteId && t.clienteId === clienteId),
    );
  }

  /** Acha o cliente pelo token do conector, comparando hashes em tempo constante. */
  async findByToken(token: string): Promise<Tenant | undefined> {
    const h = Buffer.from(sha256Hex(token), "hex");
    let found: Tenant | undefined;
    for (const t of await this.list()) {
      if (!t.tokenHash) continue;
      const other = Buffer.from(t.tokenHash, "hex");
      if (other.length === h.length && timingSafeEqual(other, h)) found = t;
    }
    return found;
  }

  async findByWebhookSecret(id: string, secret: string): Promise<Tenant | undefined> {
    const t = (await this.list()).find((x) => x.id === id);
    if (!t) return undefined;
    const a = Buffer.from(sha256Hex(secret), "hex");
    const b = Buffer.from(sha256Hex(t.webhookSegredo), "hex");
    return timingSafeEqual(a, b) ? t : undefined;
  }

  async create(
    data: Pick<Tenant, "nome" | "email" | "telefone" | "assinaturaId" | "clienteId">,
    motivo: string,
  ): Promise<Tenant> {
    const now = this.clock().toISOString();
    const t: Tenant = {
      ...data,
      telefone: data.telefone?.replace(/\D/g, "") || undefined,
      id: shortId("c", 4),
      estado: "pago",
      webhookSegredo: randomToken(24),
      criadoEm: now,
      atualizadoEm: now,
      historico: [{ em: now, de: null, para: "pago", motivo }],
    };
    await this.store.update((d) => {
      d.clientes.push(t);
    });
    return t;
  }

  async update(id: string, fn: (t: Tenant) => void): Promise<Tenant> {
    return this.store.update((d) => {
      const t = d.clientes.find((x) => x.id === id);
      if (!t) throw new UserFacingError(`Cliente ${id} não encontrado.`, "cliente_inexistente");
      fn(t);
      t.atualizadoEm = this.clock().toISOString();
      return t;
    });
  }

  async transition(id: string, to: TenantState, motivo: string): Promise<Tenant> {
    return this.update(id, (t) => {
      if (t.estado === to) return;
      if (!ALLOWED[t.estado].includes(to)) {
        throw new UserFacingError(`Não dá para ir de "${t.estado}" para "${to}".`, "transicao_invalida");
      }
      t.historico.push({ em: this.clock().toISOString(), de: t.estado, para: to, motivo });
      if (t.historico.length > 100) t.historico = t.historico.slice(-100);
      t.estado = to;
    });
  }

  /** O token atual em texto (só se foi guardado cifrado). */
  revealToken(t: Tenant): string | undefined {
    return t.tokenCifrado && this.cipher ? this.cipher.open(t.tokenCifrado) : undefined;
  }

  /** Gera um token novo para o conector (o anterior deixa de valer). Devolve o token em texto uma única vez. */
  async issueToken(id: string): Promise<string> {
    const token = `wvm_${randomToken(32)}`;
    await this.update(id, (t) => {
      t.tokenHash = sha256Hex(token);
      t.tokenCriadoEm = this.clock().toISOString();
      t.tokenCifrado = this.cipher?.seal(token);
    });
    return token;
  }
}
