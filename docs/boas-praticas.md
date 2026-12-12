# Riscos e boas práticas

Este projeto conversa com o WhatsApp por uma API não oficial (Evolution API, baseada no protocolo do WhatsApp Web, ou uazapi). Funciona bem e muita gente usa no dia a dia, mas não é a API oficial da Meta. Aqui está o que pode dar errado e como diminuir o risco. Sem alarme, sem promessa.

## O risco real

- O WhatsApp pode **restringir ou banir** um número que pareça automatizado ou que receba muitas denúncias.
- O risco cresce com: volume alto, mensagens para quem não tem seu número salvo, texto idêntico para muita gente, número recém-criado e muitas pessoas tocando em "denunciar" ou "bloquear".
- Não existe configuração que zere o risco. O que existe é usar como uma pessoa usaria.

## O que o servidor já faz por você

| Proteção | Padrão | Variável |
|---|---|---|
| Rascunho antes de enviar | ligado | `CONFIRMATION_MODE=draft` |
| Limite por hora | 30 | `SEND_LIMIT_PER_HOUR` |
| Limite por dia | 200 | `SEND_LIMIT_PER_DAY` |
| Intervalo mínimo + variação | 4 s + até 3 s | `SEND_MIN_INTERVAL_SECONDS`, `SEND_JITTER_SECONDS` |
| "digitando..." proporcional ao texto | ligado | `TYPING_SIMULATION` |
| Máximo por lote | 200 | `BULK_MAX_RECIPIENTS` |
| Só para quem estiver na lista | desligado | `ALLOWED_RECIPIENTS` |
| Nunca para estes números | vazio | `BLOCKED_RECIPIENTS` |
| Simular sem enviar | desligado | `DRY_RUN=true` |

O envio em massa troca `{nome}` pelo primeiro nome de cada pessoa, mas **não** gera variações artificiais de texto para driblar filtro. Se a mensagem precisa de truque para passar, ela provavelmente não deveria ser enviada.

## Faça

- Responda quem te procurou e mande para quem já conversa com você.
- Use `enviar_em_massa` só para listas que pediram para receber (clientes, turma, grupo de amigos) e diga como sair ("responde SAIR que eu te tiro da lista").
- Mantenha os limites padrão. Se precisar subir, suba aos poucos.
- Comece o atendente em **modo rascunho**. Ligue o automático depois de ver umas dezenas de respostas boas, com horário e, se quiser, lista de contatos.
- Cadastre perfil e base de conhecimento (preços, horários, endereço, políticas). O atendente só responde com o que está lá.
- Use um número que você já usa há tempo, com contatos reais.

## Evite

- Lista comprada ou contatos que nunca falaram com você.
- Disparo frio para centenas de pessoas no mesmo dia.
- Número novo começando já com volume alto.
- Ligar o modo automático sem base de conhecimento.
- `CONFIRMATION_MODE=direct` com um assistente que você ainda não conhece bem.

## Número novo: aquecimento sugerido

Referência prática, não regra oficial:

| Semana | Uso sugerido |
|---|---|
| 1 | Só conversas normais, de pessoa para pessoa. Nada de lote. |
| 2 | Lotes pequenos (até 20 por dia) só para quem já respondeu você. |
| 3 em diante | Suba aos poucos até os limites padrão, olhando se há bloqueios ou denúncias. |

## Atendente: o que ele faz e o que não faz

- Usa só o perfil e a base de conhecimento. Não inventa preço, prazo, desconto, horário nem disponibilidade.
- Não fecha negócio, não aceita pagamento e não promete reembolso: nesses casos, passa para você.
- Se a pessoa perguntar com sinceridade se está falando com um robô, ele diz que é um assistente virtual.
- Quando a pessoa pede um humano, ele fica em silêncio com ela por 12 horas e te avisa.
- Não responde grupos, a menos que você ligue.

## Voz clonada

Só a sua, com seu consentimento explícito, registrado com data. Clonar a voz de outra pessoa sem autorização pode ser ilegal e é contra as regras dos provedores de voz.

## Privacidade e LGPD

- As conversas que você pede para ler passam pelo assistente que você usa e pelos provedores que você ligar (voz, transcrição, OpenRouter).
- Se preferir que nada saia do seu servidor, use Kokoro (voz) e Whisper (transcrição) locais.
- A auditoria guarda quem, quando e o quê, mas não o texto das mensagens.
- Se você atende clientes, avise na sua política de privacidade que usa assistente virtual e quais dados ele acessa.

## Se o número for restrito

1. Pare os envios em lote e desligue o atendente automático (`pausar_atendente`).
2. Siga as instruções do próprio WhatsApp para pedir revisão.
3. Revise o que mudou: volume, lista, texto. Volte devagar.
