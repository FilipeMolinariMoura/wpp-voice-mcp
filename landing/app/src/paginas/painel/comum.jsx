// O que o painel e o treino de voz usam em comum: API, ícones e pequenas contas.

export const API = import.meta.env.VITE_PAINEL_API || "https://mcp.prismax.tech/api/painel";

export async function api(caminho, { metodo = "GET", corpo, bruto = false } = {}) {
  const r = await fetch(`${API}${caminho}`, {
    method: metodo,
    credentials: "include",
    headers: metodo === "GET" ? {} : { "content-type": "application/json", "x-wvm-painel": "1" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  if (bruto && r.ok) return r;
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false) {
    const e = new Error(j.erro || "Algo deu errado. Tente de novo.");
    e.status = r.status;
    throw e;
  }
  return j;
}

export function CabecalhoCartao({ numero, titulo, feito, opcional }) {
  return (
    <div className="pn-cabecalho">
      <span className={`pn-passo-num${feito ? " feito" : ""}`} aria-hidden="true">
        {feito ? <Check /> : numero}
      </span>
      <h2>{titulo}</h2>
      {feito ? <span className="pn-tag ok">Feito</span> : opcional ? <span className="pn-tag">{opcional}</span> : null}
    </div>
  );
}

export function paraBase64(blob) {
  return new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] || "");
    r.onerror = falha;
    r.readAsDataURL(blob);
  });
}

export function Check() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12.5 10 17.5 19 7" />
    </svg>
  );
}

export function Microfone() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

export const formatarTempo = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
