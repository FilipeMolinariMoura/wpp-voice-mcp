# WhatsApp Voice (versão completa)

Plugin do [WhatsApp Voice MCP](https://wpp.prismax.tech) para o Claude. Projeto independente de Filipe Molinari, sem vínculo com o WhatsApp ou a Meta.

## O que faz

- Lê e resume as suas conversas, com áudios transcritos e fotos.
- Prepara mensagens de texto, arquivos e **áudios com a sua voz clonada** (só com o seu consentimento e só com gravações suas).
- Agenda mensagens e compromissos, com lembrete.
- Envio em lote para quem espera receber, dentro de limites (30 por hora, 200 por dia).
- Atendente de IA opcional, que por padrão só escreve rascunhos.

**Toda mensagem vira rascunho.** Nada sai do seu número antes de você aprovar.

Ferramentas que enviam: `enviar_texto`, `enviar_audio`, `enviar_arquivo` e `enviar_em_massa` criam rascunhos; só `confirmar_envio` envia. Ferramentas que apagam: `base_remover`, `descartar_rascunho`, `cancelar_agendado`, `cancelar_compromisso`. Lista completa: [wpp.prismax.tech/conector#acoes](https://wpp.prismax.tech/conector#acoes).

## Instalar

1. Assine em [wpp.prismax.tech](https://wpp.prismax.tech/#planos) e ligue o seu WhatsApp pelo QR Code no painel.
2. No Claude Code ou no Cowork:

   ```
   /plugin marketplace add FilipeMolinariMoura/wpp-voice-mcp
   /plugin install whatsapp-voice@prismax
   ```

3. Clique em conectar e entre com o e-mail da assinatura (código de uso único).

No claude.ai, sem plugin: em Personalizar > Conectores, adicione um conector personalizado com o endereço `https://mcp.prismax.tech/mcp`.

## Aviso

A ligação com o WhatsApp não usa a API oficial da Meta. Uso pesado ou mensagens não solicitadas podem levar o número a ser restringido.
