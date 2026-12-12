/** Mensagens prontas do plano "Tudo pronto", em português, para WhatsApp. */
const first = (nome?: string) => (nome ?? "").trim().split(/\s+/)[0] || "tudo bem";

export function boasVindas(p: { nome?: string; codigo?: string; telefone?: string }): string {
  const codigo = p.codigo
    ? `Seu código de pareamento é:\n\n*${p.codigo}*\n\nComo usar:\n1. Abra o WhatsApp no celular${p.telefone ? ` do número ${p.telefone}` : ""}.\n2. Toque em Configurações > Dispositivos conectados > Conectar dispositivo.\n3. Toque em "Conectar com número de telefone" e digite o código acima.\n\nO código vale por poucos minutos. Se expirar, responda esta mensagem que a gente manda outro.`
    : "Daqui a pouco você recebe o código para conectar o seu WhatsApp.";
  return `Oi, ${first(p.nome)}! Aqui é do whatsapp-voice-mcp. Seu pagamento foi confirmado, obrigado! 🎉\n\n${codigo}`;
}

export function conectorPronto(p: { nome?: string; url: string; guia?: string }): string {
  return [
    `${first(p.nome)}, seu WhatsApp está conectado e o seu conector está pronto! ✅`,
    "",
    "Este é o endereço do seu conector (guarde como se fosse uma senha, não compartilhe):",
    p.url,
    "",
    "Para usar no Claude: Configurações > Conectores > Adicionar conector personalizado > cole o endereço.",
    "Para usar no ChatGPT: Configurações > Aplicativos e conectores > Modo desenvolvedor > Criar > cole o endereço.",
    p.guia ? `\nGuia completo, com outros assistentes: ${p.guia}` : "",
    "",
    'Depois é só conversar, por texto ou voz: "resume minhas conversas de hoje", "responde a Ana dizendo que amanhã eu passo lá", "manda um áudio pro João com a minha voz".',
    "Nada sai sem você confirmar.",
  ]
    .filter((l) => l !== undefined)
    .join("\n");
}

export function cobrancaAtraso(p: { nome?: string; linkFatura?: string }): string {
  return `Oi, ${first(p.nome)}. A mensalidade do whatsapp-voice-mcp ficou em aberto, então o seu conector foi pausado por enquanto.${p.linkFatura ? `\n\nPara pagar: ${p.linkFatura}` : ""}\n\nAssim que o pagamento cair, tudo volta a funcionar sozinho, do jeito que estava.`;
}

export function cancelamento(p: { nome?: string }): string {
  return `Oi, ${first(p.nome)}. Sua assinatura do whatsapp-voice-mcp foi cancelada e o conector foi desligado. Obrigado por ter usado! Se quiser voltar, é só assinar de novo que a gente reconecta.`;
}

export function avisoOperador(p: { titulo: string; linhas: string[] }): string {
  return [`🛠️ ${p.titulo}`, ...p.linhas].join("\n");
}
