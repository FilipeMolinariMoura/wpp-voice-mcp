# Arquitetura

Como o whatsapp-voice-mcp é organizado por dentro: camadas, fluxo de um envio, onde ficam os dados e por que as coisas são como são.

## Visão geral

```mermaid
flowchart TB
  subgraph Transporte
    STDIO["stdio<br/>app de desktop"]
    HTTP["HTTP sem sessão<br/>/mcp · /webhook · /agenda · /provisionamento · /healthz · /metrics"]
  end
  subgraph Núcleo
    SRV["server.ts<br/>instruções em pt-BR"]
    TOOLS["tools/<br/>38 ferramentas"]
    RES["resources.ts"]
  end
  subgraph Serviços
    OUT["outbox<br/>rascunhos"]
    SEND["sender<br/>fila por instância"]
    LIM["rate-limiter"]
    USE["usage<br/>limites do plano"]
    AG["agenda"]
    KB["knowledge<br/>BM25"]
    ATT["attendant"]
    MED["media"]
    SCH["scheduler"]
    AUD["audit"]
  end
  subgraph Provedores
    WA["whatsapp/<br/>evolution · uazapi"]
    VO["voice/<br/>elevenlabs · fish · openai-compatible · none"]
    AI["ai/openrouter<br/>chat · imagens · vídeos"]
  end
  STDIO --> SRV
  HTTP --> SRV
  HTTP --> ATT
  SRV --> TOOLS & RES
  TOOLS --> OUT & AG & KB & MED & ATT & USE
  OUT --> SEND --> LIM & USE & WA & VO
  ATT --> AI & KB & OUT
  SCH --> OUT & AG
  SEND --> AUD
```

## Camadas

| Pasta | Papel | Regra |
|---|---|---|
| `src/domain/` | Funções puras: telefone (DDD, nono dígito), resolução de destinatário, estilo, modelo `{nome}`, BM25, ICS, código de mídia, ritmo de digitação | Sem rede e sem disco. 100% testável. |
| `src/util/` | Armazenamento JSON atômico, ids, texto (normalização e radical em português), datas no fuso, fila por chave, execução de binários | Sem regra de negócio. |
| `src/providers/` | Adaptadores de API: WhatsApp, voz, transcrição, OpenRouter | Só traduzem pedidos e respostas. Nenhuma decisão de envio. |
| `src/services/` | Regras: caixa de saída, envio, limites, consumo, agenda, base, atendente, agendador, mídia, auditoria | Recebem tudo pelo `AppContext`. |
| `src/tools/` | As 38 ferramentas MCP | Validam entrada (zod), chamam serviços, devolvem texto claro para o assistente. |
| `src/transport/` | stdio e HTTP | Autenticação, limites de corpo, CORS, métricas. |
| `src/hosted/` | Clientes, provisionamento assinado, mensagens prontas | Só no `MODE=hosted`. |
| `src/admin/` | Painel de linha de comando do operador | `npm run admin -- ...` |

## Contexto por dono

Tudo que é de um dono fica num `AppContext` (`src/context.ts`): números, caixa de saída, limites, consumo, voz, agenda, base, estilo, anotações, atendente e a função `notifyOwner`. No modo local existe um contexto só (`DATA_DIR/local`). No modo hospedado, um por cliente ativo (`DATA_DIR/clientes/<id>`), criado sob demanda pelo `Runtime` e reaproveitado enquanto o cadastro do cliente não muda.

## O caminho de uma mensagem

```mermaid
sequenceDiagram
  participant A as Assistente
  participant T as enviar_texto
  participant O as Caixa de saída
  participant S as Sender
  participant L as Limites
  participant W as Evolution/uazapi
  A->>T: para "Beto", texto
  T->>T: resolve "Beto" (contatos + conversas)<br/>ambíguo? devolve opções
  T->>O: cria rascunho r-abc123 (pendente, expira em 60 min)
  T-->>A: destinatário + texto exato + "peça confirmação"
  A->>A: mostra ao usuário, ele aprova
  A->>O: confirmar_envio r-abc123
  O->>S: envia (fila por instância)
  S->>L: cabe no limite? quanto esperar?
  alt passou do limite
    S->>O: reagenda o restante para quando liberar
  else ok
    S->>W: presença "digitando..." + texto com atraso proporcional
    S->>S: auditoria sem o texto (tamanho + hash)
  end
  S-->>A: relatório
```

Pontos de projeto:

- **Rascunho primeiro.** O texto aprovado é exatamente o enviado: o rascunho guarda destinatário, texto e mídia. `CONFIRMATION_MODE=direct` existe para automações e envia na hora, só para um destinatário.
- **Fila por instância.** Dois pedidos ao mesmo número nunca correm em paralelo, então limites e intervalos valem de verdade.
- **Lote que estoura o limite não falha:** os itens restantes ficam agendados para o momento em que o limite libera, e o agendador continua.
- **Agendamento** usa a mesma caixa de saída (`agendado`, com `agendarPara`). O agendador roda a cada 30 s.

## Atendente

1. A Evolution chama `POST /webhook/whatsapp/<segredo>` com `MESSAGES_UPSERT`. O servidor responde 200 na hora e processa depois.
2. Filtros: mensagem minha, atendente desligado ou pausado, grupo, contato em atendimento humano, conversa comigo mesmo, mensagem repetida.
3. Áudio é transcrito. Pedido de humano ("falar com uma pessoa", "atendente humano"...) pausa o atendente para aquele contato por 12 h e avisa o dono.
4. O modelo (OpenRouter, resposta em JSON) recebe: regras fixas (não inventar, não fechar negócio, dizer a verdade se perguntarem se é robô), perfil, estilo, anotações do contato, trechos da base (BM25) e as últimas mensagens.
5. A resposta vira rascunho com origem `atendente`. No modo automático, dentro do horário, para contatos permitidos e quando o modelo está seguro, sai na hora. Caso contrário, o dono recebe a sugestão no WhatsApp dele e aprova pelo assistente.

Resposta fora do formato combinado nunca é enviada sozinha: vira rascunho.

## Dados

Tudo em JSON dentro de `DATA_DIR`, gravado de forma atômica (arquivo temporário + rename, permissão 0600) e com trava por arquivo dentro do processo.

| Arquivo | Conteúdo |
|---|---|
| `numeros.json` | Números conectados por apelido (modo local) |
| `rascunhos.json` | Caixa de saída: rascunhos, agendados, enviados |
| `envios.json` | Carimbos de tempo dos envios, para os limites |
| `consumo.json` | Consumo do mês por métrica |
| `voz.json` | Voz escolhida, se é clonada e quando houve consentimento |
| `midias.json` | Códigos de mídia e transcrições em cache |
| `anotacoes.json` | Notas por contato |
| `agenda.json` | Compromissos e segredo do feed .ics |
| `conhecimento.json` | Perfil, documentos e trechos da base |
| `estilo.json` | Perfil de estilo de escrita |
| `atendente.json` | Configuração, pausas e mensagens já processadas |
| `auditoria.jsonl` | Uma linha por ação, sem o texto das mensagens |
| `hosted/clientes.json` | Clientes, estado, hash do token (modo hospedado) |
| `hosted/eventos.json` | Ids de eventos de pagamento já processados |

JSON foi escolhido de propósito: um dono gera pouco volume, o backup é copiar uma pasta e não há banco para administrar. Para muitos clientes, a interface `JsonStore` é o ponto para trocar por um banco.

## Transporte HTTP

- **Sem sessão** (`sessionIdGenerator: undefined`, resposta JSON): cada POST cria um servidor MCP leve, atende e fecha. Escala horizontalmente sem estado compartilhado.
- Autenticação: `Authorization: Bearer` ou token no caminho (`/mcp/<token>`). Local: `MCP_AUTH_TOKEN`. Hospedado: token do cliente, procurado pelo hash.
- `GET /healthz`, `GET /metrics` (Prometheus, com token opcional), CORS desligado salvo `CORS_ORIGINS`, limite de corpo (`MAX_BODY_BYTES`, 413 acima), desligamento gracioso em SIGTERM.

## Provedores conferidos

| Provedor | O que foi conferido na documentação | O que não foi |
|---|---|---|
| Evolution API v2 | Envio de texto, áudio e mídia, chats, contatos, mensagens, mídia em base64, estado, conexão, criação de instância. Webhook no formato aninhado (`webhook: {...}`) da v2.2+ | O formato achatado da referência antiga do `webhook/set` |
| uazapi | Cabeçalhos `token`/`admintoken`, envio, corpo do webhook e envelope do evento | Corpo e resposta de `/message/find`, campos de `/message/download`, `replyid` e `docName` (marcados no código) |
| ElevenLabs | Texto para fala, lista de vozes, clonagem instantânea (`/v1/voices/add`), fala para texto | O modelo padrão de transcrição (`scribe_v1`) pode mudar |
| OpenRouter | `/chat/completions`, `/images`, `/videos` (202 + consulta + `/content?index=0`) | Preços mudam: confira a página do modelo |

Nenhum teste automatizado chama API real: os provedores são testados com `fetch` simulado e o resto com provedores falsos (`tests/fakes.ts`).
