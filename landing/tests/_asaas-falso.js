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
      if (corpo.billingType === "CREDIT_CARD" && corpo.creditCard?.number === "4000000000000002") {
        return resp(400, { errors: [{ code: "invalid_creditCard", description: "Transação não autorizada. Verifique os dados do cartão de crédito e tente novamente." }] });
      }
      const { creditCard, creditCardHolderInfo, ...semCartao } = corpo;
      const s = { object: "subscription", id: `sub_${++seq}`, status: "ACTIVE", deleted: false, ...semCartao };
      estado.assinaturas.push(s);
      if (gerarCobranca) {
        const status = corpo.billingType === "CREDIT_CARD" ? "CONFIRMED" : "PENDING";
        estado.cobrancas.push({ object: "payment", id: `pay_${++seq}`, subscription: s.id, customer: s.customer, status, value: s.value, billingType: s.billingType, dueDate: s.nextDueDate, invoiceUrl, bankSlipUrl: corpo.billingType === "BOLETO" ? `${invoiceUrl}/boleto` : null, deleted: false });
      }
      return resp(200, s);
    }
    if (metodo === "DELETE" && (m = caminho.match(/^\/subscriptions\/([^/]+)$/))) {
      const s = estado.assinaturas.find((x) => x.id === m[1]);
      if (!s) return resp(404, { errors: [] });
      s.deleted = true;
      s.status = "INACTIVE";
      estado.cobrancas.filter((c) => c.subscription === s.id && c.status === "PENDING").forEach((c) => (c.deleted = true));
      return resp(200, { deleted: true, id: s.id });
    }
    if (metodo === "GET" && (m = caminho.match(/^\/payments\/([^/]+)\/pixQrCode$/))) {
      return resp(200, { success: true, encodedImage: "iVBORw0KGgo=", payload: `00020126pix-${m[1]}`, expirationDate: "2027-01-01 23:59:59" });
    }
    if (metodo === "GET" && (m = caminho.match(/^\/payments\/([^/]+)\/identificationField$/))) {
      return resp(200, { identificationField: "00190000090123456789012345678901234567890123", nossoNumero: "1", barCode: "0019" });
    }
    if (metodo === "GET" && (m = caminho.match(/^\/payments\/([^/]+)$/))) {
      const c = estado.cobrancas.find((x) => x.id === m[1]);
      return c ? resp(200, c) : resp(404, { errors: [] });
    }
    if (metodo === "GET" && (m = caminho.match(/^\/subscriptions\/(.+)\/payments$/))) {
      return resp(200, { object: "list", data: estado.cobrancas.filter((c) => c.subscription === m[1]) });
    }
    return resp(404, { errors: [{ description: "rota desconhecida" }] });
  }
  return { fetchFalso, estado };
}
