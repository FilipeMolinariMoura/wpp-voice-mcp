/*
 * Configuração do site. É pública: tudo aqui aparece para quem abrir a página.
 * Nunca coloque chave de API, token ou segredo neste arquivo.
 *
 * O que você troca aqui muda o site inteiro, sem mexer no HTML.
 */
window.WVM_CONFIG = {
  /*
   * CHECKOUT_LINK (modo principal)
   *   O link de pagamento recorrente criado no painel do Asaas:
   *   Cobranças > Links de pagamento > Criar > tipo "Assinatura", valor 49,90, mensal,
   *   Pix, boleto e cartão. Cole o endereço completo aqui.
   *   Enquanto tiver "SEU_CODIGO", o site ignora o link e usa o formulário próprio
   *   (modo avançado, função /api/assinar na Vercel).
   */
  CHECKOUT_LINK: "https://www.asaas.com/c/zabh2fsjx6ns8kdo",
  API_ASSINAR: "/api/assinar",

  GITHUB_URL: "https://github.com/FilipeMolinariMoura/whatsapp-voice-mcp",

  /* Landing do Prisma, o produto completo (seção "Quer tudo pronto, sem conector?"). */
  PRISMA_URL: "https://prismax.tech/",

  /*
   * Prazo para entregar o WhatsApp pronto depois do pagamento confirmado, em horas.
   * Aparece em obrigado.html e nas dúvidas. Troque "[PRAZO]" por um número, por exemplo 24.
   */
  PRAZO_ATIVACAO_HORAS: "[PRAZO]",

  /*
   * LIMITES do plano "Tudo pronto", por mês. ESTE É O ÚNICO LUGAR onde eles ficam:
   * o cartão do plano e as dúvidas leem daqui. Para mudar um número, mude só aqui
   * (e as variáveis de ambiente do servidor, para o limite valer de verdade).
   */
  LIMITES: [
    { chave: "voz", rotulo: "Áudio com a sua voz clonada", valor: "20.000 caracteres", detalhe: "cerca de 20 minutos de áudio por mês" },
    { chave: "atendente", rotulo: "Respostas do atendente de IA", valor: "500", detalhe: "por mês" },
    { chave: "imagens", rotulo: "Imagens geradas", valor: "30", detalhe: "por mês" },
    { chave: "videos", rotulo: "Vídeos curtos gerados", valor: "2", detalhe: "por mês" },
    { chave: "envios", rotulo: "Mensagens enviadas", valor: "200 por dia", detalhe: "até 30 por hora, para proteger o seu número" },
  ],

  /*
   * CLIENTES do carrossel "Quem já usa".
   *   exibir      true mostra, false esconde (sem apagar a linha).
   *   logo        caminho de um arquivo em assets/clientes/ (baixado do site ou perfil oficial
   *               do cliente). Vazio: o nome aparece em texto.
   *   depoimento  frase real, autorizada por escrito. Vazio: não aparece nada.
   *   autor       quem falou (nome e cargo). Só aparece junto do depoimento.
   *   resultado   número real, conferido. Vazio: não aparece nada.
   * Nunca invente depoimento nem número.
   */
  CLIENTES: [
    { nome: "Ótica Legal", nicho: "Ótica e varejo", logo: "", exibir: true, depoimento: "", autor: "", resultado: "" },
    // Nicho a confirmar com a Rafaela.
    { nome: "Branphi", nicho: "Moda e e-commerce", logo: "", exibir: true, depoimento: "", autor: "", resultado: "" },
    { nome: "CliniQ Aura", nicho: "Clínica e saúde", logo: "", exibir: true, depoimento: "", autor: "", resultado: "" },
    { nome: "Roma Inside Sales", nicho: "Vendas B2B", logo: "", exibir: true, depoimento: "", autor: "", resultado: "" },
    // Logo oficial no cabeçalho de https://assertivafoodservice.com.br (baixe e salve em assets/clientes/).
    { nome: "Assertiva Food Service", nicho: "Food service e franquias", logo: "", exibir: true, depoimento: "", autor: "", resultado: "" },
  ],
};
