/** Um Asaas de mentira como função fetch, para os testes. Registra as chamadas. */
export function criarAsaasFalso({ invoiceUrl = "https://sandbox.asaas.com/i/abc123", gerarCobranca = true } = {}) {
  const estado = { clientes: [], assinaturas: [], cobrancas: [], chamadas: [] };
  let seq = 0;
  const resp = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });

  async function fetchFalso(url, init = {}) {
    const u = new URL(url);
    const metodo = init.method || "GET";
    const caminho = u.pathname.replace(/^\/v3/, "");
    const corpo = init.body ? JSON.parse(init.body) : undefined;
    estado.chamadas.push({ metodo, caminho, query: Object.fromEntries(u.searchParams), corpo, headers: init.headers });
    if (!init.headers?.access_token) return resp(401, { errors: [{ code: "invalid_access_token" }] });
    if (metodo === "GET" && init.body) return resp(403, {});
    let m;
    if (metodo === "GET" && caminho === "/customers") {
      const data = estado.clientes.filter((c) => c.cpfCnpj === u.searchParams.get("cpfCnpj"));
      return resp(200, { object: "list", hasMore: false, totalCount: data.length, data });
    }
    if (metodo === "POST" && caminho === "/customers") {
      if (corpo.cpfCnpj === "00000000191") return resp(400, { errors: [{ code: "invalid_cpfCnpj", description: "O CPF/CNPJ informado é inválido." }] });
      const c = { object: "customer", id: `cus_${++seq}`, deleted: false, ...corpo };
      estado.clientes.push(c);
      return resp(200, c);
    }
    if (metodo === "GET" && (m = caminho.match(/^\/customers\/(.+)$/))) {
      const c = estado.clientes.find((x) => x.id === m[1]);
      return c ? resp(200, c) : resp(404, { errors: [] });
    }
    if (metodo === "GET" && caminho === "/subscriptions") {
      const data = estado.assinaturas.filter((s) => s.customer === u.searchParams.get("customer"));
      return resp(200, { object: "list", data });
    }
    if (metodo === "POST" && caminho === "/subscriptions") {
      const s = { object: "subscription", id: `sub_${++seq}`, status: "ACTIVE", deleted: false, ...corpo };
      estado.assinaturas.push(s);
      if (gerarCobranca) {
        estado.cobrancas.push({ object: "payment", id: `pay_${++seq}`, subscription: s.id, customer: s.customer, status: "PENDING", dueDate: s.nextDueDate, invoiceUrl, deleted: false });
      }
      return resp(200, s);
    }
    if (metodo === "GET" && (m = caminho.match(/^\/subscriptions\/(.+)\/payments$/))) {
      return resp(200, { object: "list", data: estado.cobrancas.filter((c) => c.subscription === m[1]) });
    }
    return resp(404, { errors: [{ description: "rota desconhecida" }] });
  }
  return { fetchFalso, estado };
}
