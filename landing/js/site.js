/**
 * Comportamento da landing. Sem dependências e sem build.
 *  - Demonstração do rascunho no herói (aprovar -> digitando -> mensagem e áudio enviados).
 *  - Barra fixa do plano no celular, depois que o botão do herói sai da tela.
 *  - Botões "Assinar": link de pagamento recorrente do Asaas (modo principal, config.js)
 *    ou o formulário próprio com /api/assinar (modo avançado, quando não há link).
 *  - Limites do plano, prazo de ativação, clientes e link do Prisma, lidos de config.js.
 */
import { mascararDocumento, mascararTelefone, validarAssinatura } from "./validacao.js";

const config = window.WVM_CONFIG || {};
const semMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (sel, raiz = document) => raiz.querySelector(sel);
const esperar = (ms) => new Promise((r) => setTimeout(r, semMovimento ? 0 : ms));

function registrar(evento, dados = {}) {
  // Gancho para analytics (Google Tag Manager, Meta Pixel). Sem nada configurado, não faz nada.
  if (Array.isArray(window.dataLayer)) window.dataLayer.push({ event: evento, ...dados });
  document.dispatchEvent(new CustomEvent(`wvm:${evento}`, { detail: dados }));
}

/* ── Demonstração ───────────────────────────────────── */
function iniciarDemo() {
  const aprovar = $("#demo-aprovar");
  const ajustar = $("#demo-ajustar");
  const rascunho = $("#demo-rascunho");
  const digitando = $("#demo-digitando");
  const enviada = $("#demo-enviada");
  const audio = $("#demo-audio");
  const status = $("#demo-status");
  if (!aprovar || !rascunho) return;

  let rodando = false;

  const mostrar = (el) => {
    el.hidden = false;
    if (!semMovimento) el.classList.add("surgir");
  };

  aprovar.addEventListener("click", async () => {
    if (rodando) return;
    rodando = true;
    registrar("demo_aprovar");
    status.textContent = "Aprovado. Enviando no seu ritmo…";
    rascunho.classList.add("enviado");
    await esperar(350);
    rascunho.hidden = true;
    mostrar(digitando);
    await esperar(1600);
    digitando.hidden = true;
    mostrar(enviada);
    await esperar(1100);
    mostrar(audio);
    status.textContent = "Enviado: a mensagem e o áudio com a sua voz.";
    const repetir = document.createElement("button");
    repetir.type = "button";
    repetir.className = "botao-mini";
    repetir.textContent = "Ver de novo";
    repetir.addEventListener("click", () => {
      [digitando, enviada, audio].forEach((el) => {
        el.hidden = true;
        el.classList.remove("surgir");
      });
      rascunho.hidden = false;
      rascunho.classList.remove("enviado");
      status.textContent = "Toque em “Aprovar e enviar” para ver o envio.";
      rodando = false;
      aprovar.focus();
    });
    status.append(" ", repetir);
  });

  ajustar?.addEventListener("click", () => {
    status.textContent = "No seu assistente, é só dizer: “tira o emoji” ou “deixa mais curto”. Ele refaz o rascunho.";
  });
}

/* ── Barra fixa (celular) ───────────────────────────── */
function iniciarBarraFixa() {
  const barra = $("#barra-fixa");
  const alvo = $("#cta-heroi");
  if (!barra || !alvo || !("IntersectionObserver" in window)) return;
  const raiz = document.documentElement;
  const celular = window.matchMedia("(max-width: 767px)");
  let passouDoHeroi = false;

  const aplicar = () => {
    const aberto = $("#checkout")?.open;
    const visivel = celular.matches && passouDoHeroi && !aberto;
    barra.classList.toggle("visivel", visivel);
    barra.toggleAttribute("inert", !visivel);
    barra.setAttribute("aria-hidden", String(!visivel));
    if (visivel) raiz.style.setProperty("--altura-barra", `${barra.offsetHeight + 20}px`);
    else raiz.style.removeProperty("--altura-barra");
  };

  new IntersectionObserver(([entrada]) => {
    passouDoHeroi = !entrada.isIntersecting && entrada.boundingClientRect.top < 0;
    aplicar();
  }).observe(alvo);
  celular.addEventListener("change", aplicar);
  document.addEventListener("wvm:checkout_toggle", aplicar);
}

/* ── Checkout ───────────────────────────────────────── */
const MAPA_ERROS = { nome: "e-nome", email: "e-email", cpfCnpj: "e-doc", telefone: "e-tel", aceite: "e-aceite" };
const MAPA_CAMPOS = { nome: "f-nome", email: "f-email", cpfCnpj: "f-doc", telefone: "f-tel", aceite: "f-aceite" };

function linkDeCheckoutValido(valor) {
  // O exemplo de config.js (com SEU_CODIGO) conta como "sem link": cai no formulário próprio.
  if (!valor || /SEU_CODIGO/i.test(valor)) return null;
  try {
    const u = new URL(valor);
    return u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

/** Só abre fatura do próprio Asaas (ou do próprio site, em teste local). */
function destinoSeguro(url) {
  try {
    const u = new URL(url, window.location.href);
    if (u.origin === window.location.origin) return u.href;
    if (u.protocol === "https:" && (u.hostname === "asaas.com" || u.hostname.endsWith(".asaas.com"))) return u.href;
  } catch {
    /* cai no null */
  }
  return null;
}

function iniciarCheckout() {
  const dialogo = $("#checkout");
  const form = $("#checkout-form");
  const enviar = $("#checkout-enviar");
  const geral = $("#e-geral");
  if (!dialogo || !form) return;

  const linkSimples = linkDeCheckoutValido(config.CHECKOUT_LINK || "");

  const abrir = (origem) => {
    registrar("checkout_inicio", { origem, modo: linkSimples ? "link" : "integrado" });
    if (linkSimples) {
      window.location.assign(linkSimples);
      return;
    }
    if (typeof dialogo.showModal !== "function") {
      // Navegador muito antigo: sem <dialog>, leva para os planos.
      document.getElementById("planos")?.scrollIntoView();
      return;
    }
    dialogo.showModal();
    document.dispatchEvent(new CustomEvent("wvm:checkout_toggle"));
    $("#f-nome")?.focus();
  };

  document.querySelectorAll("[data-assinar]").forEach((el) => {
    el.addEventListener("click", (ev) => {
      ev.preventDefault();
      abrir(el.closest("section,header,.barra-fixa")?.id || el.className);
    });
  });

  const fechar = () => dialogo.close();
  $("#checkout-fechar")?.addEventListener("click", fechar);
  dialogo.addEventListener("click", (ev) => {
    if (ev.target === dialogo) fechar(); // clique no fundo escuro
  });
  dialogo.addEventListener("close", () => document.dispatchEvent(new CustomEvent("wvm:checkout_toggle")));

  const doc = $("#f-doc");
  const tel = $("#f-tel");
  doc?.addEventListener("input", () => (doc.value = mascararDocumento(doc.value)));
  tel?.addEventListener("input", () => (tel.value = mascararTelefone(tel.value)));

  const campo = (nome) => form.elements.namedItem(nome);
  const ler = () => ({
    nome: campo("nome").value,
    email: campo("email").value,
    cpfCnpj: campo("cpfCnpj").value,
    telefone: campo("telefone").value,
    aceite: campo("aceite").checked,
    site: campo("site").value,
  });

  const mostrarErros = (erros = {}, somente) => {
    for (const [campo, idErro] of Object.entries(MAPA_ERROS)) {
      if (somente && campo !== somente) continue;
      const msg = erros[campo] || "";
      document.getElementById(idErro).textContent = msg;
      document.getElementById(MAPA_CAMPOS[campo]).setAttribute("aria-invalid", msg ? "true" : "false");
    }
  };

  // Valida o campo ao sair dele, sem gritar enquanto a pessoa ainda digita.
  for (const [campo, id] of Object.entries(MAPA_CAMPOS)) {
    const el = document.getElementById(id);
    el?.addEventListener("blur", () => {
      if (!el.value && el.type !== "checkbox") return;
      const v = validarAssinatura(ler());
      mostrarErros(v.ok ? {} : v.erros, campo);
    });
  }

  const ocupado = (sim) => {
    enviar.disabled = sim;
    enviar.setAttribute("aria-busy", String(sim));
    $(".rotulo", enviar).textContent = sim ? "Abrindo o pagamento…" : "Ir para o pagamento";
  };

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    geral.textContent = "";
    const dados = ler();
    const v = validarAssinatura(dados);
    if (!v.ok && !v.robo) {
      mostrarErros(v.erros);
      const primeiro = Object.keys(MAPA_CAMPOS).find((c) => v.erros[c]);
      if (primeiro) document.getElementById(MAPA_CAMPOS[primeiro]).focus();
      return;
    }
    mostrarErros({});
    ocupado(true);
    try {
      const r = await fetch(config.API_ASSINAR || "/api/assinar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dados),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.invoiceUrl) {
        const destino = destinoSeguro(j.invoiceUrl);
        if (destino) {
          registrar("checkout_fatura");
          window.location.assign(destino);
          return;
        }
      }
      if (r.ok && j.redirect) {
        const destino = destinoSeguro(j.redirect);
        if (destino) {
          window.location.assign(destino);
          return;
        }
      }
      if (r.ok && j.jaAssinante) {
        geral.textContent = j.mensagem || "Você já tem uma assinatura ativa.";
        ocupado(false);
        return;
      }
      if (j.erros) mostrarErros(j.erros);
      geral.textContent =
        j.erro ||
        (r.status === 429
          ? "Muitas tentativas seguidas. Espere alguns minutos e tente de novo."
          : j.erros
            ? "Confira os campos destacados."
            : "Não conseguimos abrir o pagamento agora. Tente de novo em alguns minutos.");
    } catch {
      geral.textContent = "Sem conexão com o servidor. Confira a internet e tente de novo.";
    }
    ocupado(false);
  });
}

/* ── Conteúdo vindo de config.js ────────────────────── */
function criar(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto) el.textContent = texto;
  return el;
}
const preenchido = (v) => typeof v === "string" && v.trim() !== "";

/** Limites mensais: uma lista só em config.js, desenhada em todo [data-limites]. */
function renderizarLimites() {
  const limites = Array.isArray(config.LIMITES) ? config.LIMITES : [];
  document.querySelectorAll("[data-limites]").forEach((lista) => {
    lista.replaceChildren(
      ...limites
        .filter((l) => preenchido(l?.rotulo) && preenchido(l?.valor))
        .map((l) => {
          const li = criar("li");
          li.append(criar("span", "limite-rotulo", l.rotulo), criar("span", "limite-valor", l.valor));
          if (preenchido(l.detalhe)) li.append(criar("span", "limite-detalhe", l.detalhe));
          return li;
        }),
    );
  });
}

function preencherPrazo() {
  const prazo = config.PRAZO_ATIVACAO_HORAS;
  if (prazo === undefined || prazo === null || String(prazo).trim() === "") return;
  document.querySelectorAll("[data-prazo]").forEach((el) => (el.textContent = String(prazo)));
}

function ligarPrisma() {
  try {
    const u = new URL(config.PRISMA_URL || "");
    if (u.protocol !== "https:") return;
    document.querySelectorAll("[data-prisma]").forEach((a) => {
      a.href = u.href;
      a.addEventListener("click", () => registrar("prisma_clique"));
    });
  } catch {
    /* mantém o link escrito no HTML */
  }
}

/** Só aceita logo salvo no próprio site (assets/clientes/...), nunca de fora. */
function logoLocal(caminho) {
  if (!preenchido(caminho)) return null;
  try {
    const u = new URL(caminho, window.location.href);
    return u.origin === window.location.origin ? u.href : null;
  } catch {
    return null;
  }
}

function itemCliente(c, copia) {
  const li = criar("li", "cliente");
  if (copia) li.setAttribute("aria-hidden", "true");
  const logo = logoLocal(c.logo);
  if (logo) {
    const img = document.createElement("img");
    img.src = logo;
    img.alt = copia ? "" : c.nome;
    img.loading = "lazy";
    img.decoding = "async";
    li.append(img);
  } else {
    li.append(criar("span", "cliente-nome", c.nome));
  }
  if (preenchido(c.nicho)) li.append(criar("span", "cliente-nicho", c.nicho));
  return li;
}

/** Carrossel "Quem já usa": desenha só quem está com exibir: true; depoimento e resultado só se preenchidos. */
function renderizarClientes() {
  const caixa = $("[data-clientes]");
  if (!caixa) return;
  const clientes = (Array.isArray(config.CLIENTES) ? config.CLIENTES : []).filter(
    (c) => c && c.exibir !== false && preenchido(c.nome),
  );
  const secao = caixa.closest("section");
  if (!clientes.length) {
    if (secao) secao.hidden = true;
    return;
  }

  const trilho = criar("ul", "clientes-trilho");
  trilho.setAttribute("aria-label", "Clientes");
  // Duas voltas da lista: a segunda é só visual (aria-hidden) e fecha o loop infinito.
  let voltas = [false, true];
  // Com poucos nomes a faixa fica curta: repete até encher a tela.
  if (clientes.length < 6) voltas = [false, true, true, true];
  voltas.forEach((copia) => clientes.forEach((c) => trilho.append(itemCliente(c, copia))));
  caixa.replaceChildren(trilho);

  const provas = $("[data-clientes-provas]");
  if (!provas) return;
  const comProva = clientes.filter((c) => preenchido(c.depoimento) || preenchido(c.resultado));
  provas.replaceChildren(
    ...comProva.map((c) => {
      const art = criar("article", "prova");
      if (preenchido(c.depoimento)) {
        const bq = document.createElement("blockquote");
        bq.append(criar("p", "", `“${c.depoimento.trim()}”`));
        art.append(bq);
      }
      if (preenchido(c.resultado)) art.append(criar("p", "prova-resultado", c.resultado));
      const quem = [preenchido(c.autor) ? c.autor.trim() : "", c.nome].filter(Boolean).join(", ");
      art.append(criar("p", "prova-autor", quem));
      return art;
    }),
  );
}

iniciarDemo();
iniciarBarraFixa();
iniciarCheckout();
renderizarLimites();
preencherPrazo();
ligarPrisma();
renderizarClientes();
