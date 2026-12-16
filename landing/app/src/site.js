/*
 * Fonte única de links, plano, limites e listas que as seções usam.
 * É pública (vai para o navegador): nunca coloque segredo aqui.
 */
export const LINKS = {
  // Checkout próprio (Pix, cartão ou boleto na nossa página).
  assinar: "/assinar",
  painel: "/painel",
  sobre: "/sobre",
  // Página que ensina a adicionar o conector no Claude ou no ChatGPT. Só isso.
  conectar: "/instalar",
  instalar: "/instalar",
  // Código aberto: o resto (auto-hospedar, Docker, detalhes) fica no GitHub, nunca na landing.
  github: "https://github.com/FilipeMolinariMoura/wpp-voice-mcp",
  githubTexto: "Dê uma estrela no GitHub",
  termos: "/termos.html",
  privacidade: "/privacidade.html",
  prisma: "https://prismax.tech/?utm_source=wpp-voice&utm_medium=menu",
};

/* Quem faz o produto (página /sobre). Só fatos e links públicos do próprio autor. */
export const AUTOR = {
  nome: "Filipe Molinari",
  foto: "/brand/filipe.jpg",
  bio: "Desenvolvedor fullstack, criador do WhatsApp Voice MCP e do Prisma, a plataforma completa para quem vende pelo WhatsApp. Construo em público: o código do conector está aberto no GitHub.",
  github: "https://github.com/FilipeMolinariMoura",
  linkedin: "https://www.linkedin.com/in/filipe-molinari-8814b22bb/",
  instagram: "https://www.instagram.com/femmolinari/",
};

/* Prazo máximo, em horas, para entregar o WhatsApp pronto depois do pagamento. Igual ao de ../config.js. */
export const PRAZO_ATIVACAO_HORAS = 24;

export const MARCA = {
  nome: "WhatsApp Voice MCP",
  tagline: "Seu WhatsApp, do seu jeito, com a sua voz.",
  logo: "/brand/logo.svg",
  wordmark: "/brand/logo-wordmark-light.svg", // para fundo claro
  wordmarkEscuro: "/brand/logo-wordmark.svg", // para fundo escuro
};

export const PLANO = {
  nome: "Tudo pronto",
  de: "R$ 199",
  por: "R$ 49,90",
  periodo: "/mês",
};

/* Limites do plano Tudo pronto, por mês. Iguais aos de ../config.js e do servidor. */
export const LIMITES = [
  { rotulo: "Áudio com a sua voz clonada", valor: "20.000 caracteres", detalhe: "cerca de 20 minutos por mês" },
  { rotulo: "Respostas do atendente de IA", valor: "500", detalhe: "por mês" },
  { rotulo: "Imagens geradas", valor: "30", detalhe: "por mês" },
  { rotulo: "Vídeos curtos gerados", valor: "2", detalhe: "por mês" },
  { rotulo: "Mensagens enviadas", valor: "200 por dia", detalhe: "até 30 por hora, para proteger o seu número" },
];

/* Clientes reais. Quem tem `fundo` entra no carrossel (vendas/Clientes.jsx); sem `logo`, vai o nome escrito (`escrito` quebra em duas linhas). Sem depoimento nem número até chegarem autorizados. */
export const CLIENTES = [
  { nome: "Ótica Legal", nicho: "Ótica e varejo", logo: "/clientes/otica-legal.webp", largura: 247, altura: 280, fundo: "#06187b" },
  {
    nome: "Branphi",
    nicho: "Moda e e-commerce",
    logo: "/clientes/branphi.webp",
    largura: 157,
    altura: 315,
    fundo: "linear-gradient(135deg, #b98274 0%, #ebbeb0 52%, #c48f80 100%)",
  },
  { nome: "CliniQ Aura", nicho: "Clínica e saúde" },
  { nome: "Roma Inside Sales", nicho: "Vendas B2B", logo: "/clientes/roma-inside-sales.webp", largura: 560, altura: 224, fundo: "#17090b" },
  { nome: "Assertiva Food Service", nicho: "Food service e franquias" },
  { nome: "Dra. Karina Molinari", nicho: "Saúde integrativa", logo: "/clientes/dra-karina-molinari.webp", largura: 560, altura: 181, fundo: "#2a1c1f" },
  { nome: "CNA Catanduva", nicho: "Escola de inglês", logo: "/clientes/cna.svg", largura: 233, altura: 63, fundo: "#fdecef" },
  { nome: "Levvo Books", nicho: "Contabilidade nos EUA", logo: "/clientes/levvo-books.svg", largura: 389, altura: 80, fundo: "#0d2240" },
  { nome: "Palco", nicho: "Shows e eventos", logo: "/clientes/palco.webp", largura: 560, altura: 166, fundo: "#0b1220" },
  {
    nome: "Wenzel Advogados Associados",
    nicho: "Advocacia",
    escrito: ["Wenzel", "Advogados Associados"],
    fundo: "linear-gradient(135deg, #243a5a 0%, #42689c 100%)",
  },
  { nome: "Climatop", nicho: "Climatização", logo: "/clientes/climatop.webp", largura: 560, altura: 166, fundo: "#0f2a62" },
  { nome: "Visão Four", nicho: "Importação e distribuição", fundo: "linear-gradient(135deg, #23262d 0%, #3b414c 100%)" },
  { nome: "Jobim", nicho: "Software sob medida", logo: "/clientes/jobim.webp", largura: 560, altura: 123, fundo: "#150f1e" },
];

/* Assistentes cuja documentação oficial aceita conector MCP remoto (docs/assistentes.md). */
export const ASSISTENTES = [
  { nome: "Claude", icone: "/icons/claude.svg", nota: "todos os planos, inclusive no celular" },
  { nome: "ChatGPT", icone: null, nota: "Business e Enterprise, no site" },
  { nome: "Gemini", icone: "/icons/googlegemini.svg", nota: "conta pessoal nos EUA" },
  { nome: "Grok", icone: null, nota: "todos os planos" },
  { nome: "Le Chat (Mistral)", icone: "/icons/mistralai.svg", nota: "" },
  { nome: "Perplexity", icone: "/icons/perplexity.svg", nota: "Pro e Enterprise" },
  { nome: "Manus", icone: null, nota: "" },
  { nome: "Cursor", icone: "/icons/cursor.svg", nota: "" },
  { nome: "GitHub Copilot", icone: "/icons/githubcopilot.svg", nota: "no VS Code" },
  { nome: "Windsurf", icone: "/icons/windsurf.svg", nota: "" },
  { nome: "LM Studio", icone: "/icons/lmstudio.svg", nota: "" },
];

export const INTEGRACOES = [
  { nome: "WhatsApp", icone: "/icons/whatsapp.svg" },
  { nome: "ElevenLabs", icone: "/icons/elevenlabs.svg" },
  { nome: "Fish Audio", icone: "/icons/fishaudio.svg" },
  { nome: "Kokoro", icone: null },
  { nome: "Whisper", icone: null },
  { nome: "OpenRouter", icone: "/icons/openrouter.svg" },
  { nome: "Google Agenda", icone: "/icons/googlecalendar.svg" },
  { nome: "ByteDance Seedream", icone: "/icons/bytedance.svg" },
  { nome: "n8n", icone: "/icons/n8n.svg" },
  { nome: "Make", icone: "/icons/make.svg" },
  { nome: "Zapier", icone: "/icons/zapier.svg" },
  { nome: "Meta", icone: "/icons/meta.svg" },
  { nome: "Instagram", icone: "/icons/instagram.svg" },
  { nome: "Facebook", icone: "/icons/facebook.svg" },
  { nome: "Pix", icone: "/icons/pix.svg" },
];
