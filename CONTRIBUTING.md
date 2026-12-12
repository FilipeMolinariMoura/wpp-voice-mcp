# Como contribuir

Obrigado por querer ajudar. Issues, ideias e pull requests são bem-vindos.

## Preparar o ambiente

```bash
npm ci
npm run check    # tipos, lint, formatação e testes
npm run build
```

Para os testes de PDF e vídeo, instale `poppler-utils` e `ffmpeg` (sem eles, esses testes são pulados).

## Regras do projeto

- **Nada de API real nos testes.** Use os provedores falsos de `tests/fakes.ts` ou `fetch` simulado.
- **Confirmação antes de enviar é sagrada.** Nenhuma ferramenta nova pode enviar mensagem sem passar pela caixa de saída.
- **Domínio puro.** Regra que não precisa de rede nem disco vai em `src/domain/`, com teste.
- **Português do Brasil** em nomes de ferramentas, descrições, mensagens e documentação. Sem travessão; use dois-pontos, vírgula ou ponto.
- **Sem segredo em arquivo.** Variável nova entra no `src/config.ts` e no `.env.example`, vazia e comentada.
- **API não conferida na documentação** fica marcada no código com um comentário dizendo o que não foi conferido.
- Cobertura mínima: 85% de linhas em `src/domain` e 75% em `src/services` (o `npm run coverage` confere).

## Pull request

1. Crie um branch a partir de `main`.
2. Escreva o teste junto com a mudança.
3. Rode `npm run check`.
4. Descreva o que mudou e por quê. Se mexeu em ferramenta, mostre um exemplo de pedido e resposta.
5. Atualize o `CHANGELOG.md` na seção "Não lançado".

## Adicionar um provedor

- WhatsApp: implemente `WhatsAppProvider` (`src/providers/whatsapp/types.ts`) e registre em `src/providers/whatsapp/index.ts`.
- Voz ou transcrição: `TtsProvider` e `SttProvider` (`src/providers/voice/types.ts`).
- Teste os formatos de pedido e resposta com `fetch` simulado, como em `tests/providers.test.ts`.
