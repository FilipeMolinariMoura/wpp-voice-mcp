# Modo hospedado (operação do plano Tudo pronto)

Como rodar um servidor só para vários clientes: cada um com a própria instância de WhatsApp, o próprio token de conector, os próprios dados e limites mensais. Este documento é para quem opera o serviço.

## Configuração

```dotenv
MODE=hosted
MCP_TRANSPORT=http
PUBLIC_URL=https://mcp.seudominio.com.br
OWNER_PHONE=5511999999999        # seu WhatsApp de operador: recebe os avisos
ADMIN_INSTANCE=operador          # instância que manda avisos e boas-vindas
PROVISIONING_SECRET=             # igual ao da landing
AUTO_PROVISION=false             # comece no manual
TTS_PROVIDER=elevenlabs
ELEVENLABS_API_KEY=
STT_PROVIDER=elevenlabs
OPENROUTER_API_KEY=
```

No modo hospedado os limites do plano valem sempre (`ENFORCE_USAGE_LIMITS` é verdadeiro por padrão): 20.000 caracteres de voz, 500 respostas do atendente, 30 imagens e 2 vídeos por mês, mais 30 envios por hora e 200 por dia. Cada cliente pode ter limites próprios no cadastro.

## Estados do cliente

```mermaid
stateDiagram-v2
  [*] --> pago: pagamento confirmado
  pago --> aguardando_instancia
  aguardando_instancia --> aguardando_conexao: criar-instancia (código de pareamento)
  aguardando_conexao --> ativo: ativar (URL do conector)
  ativo --> suspenso: pagamento em atraso
  suspenso --> ativo: pagamento regularizado
  ativo --> desativado: assinatura cancelada
  suspenso --> desativado: assinatura cancelada
  desativado --> aguardando_instancia: voltou a pagar (sem instância)
  desativado --> ativo: voltou a pagar (com instância e token)
```

Só `ativo` autentica. Um cliente `suspenso` ou `desativado` recebe uma mensagem clara em português no assistente, e o webhook dele é ignorado.

## Do pagamento ao conector

```mermaid
sequenceDiagram
  participant C as Cliente
  participant AS as Asaas
  participant L as Landing (landing/api)
  participant M as whatsapp-voice-mcp
  participant O as Você (operador)
  participant E as Evolution API
  C->>AS: paga o link recorrente
  AS->>L: webhook do Asaas
  L->>M: POST /provisionamento/webhook<br/>X-WVM-Signature: t=..., v1=HMAC-SHA256
  M->>M: confere assinatura (5 min) e id do evento (idempotente)
  M->>M: cria cliente: pago -> aguardando_instancia
  M->>O: aviso no seu WhatsApp
  alt AUTO_PROVISION=false (padrão)
    O->>M: npm run admin -- criar-instancia <id> --enviar
  else AUTO_PROVISION=true
    M->>M: cria sozinho
  end
  M->>E: cria instância wvm-<id> + webhook
  M->>C: boas-vindas com código de pareamento
  C->>E: digita o código no WhatsApp
  alt manual
    O->>M: npm run admin -- ativar <id> --enviar
  else automático
    M->>E: confere conexão a cada 30 s
  end
  M->>C: URL do conector + guia do assistente
```

### Assinatura

A landing assina cada evento assim (veja `landing/api/_lib/provisionamento.js`):

```text
X-WVM-Signature: t=<unix em segundos>,v1=<hex de HMAC-SHA256(PROVISIONING_SECRET, "<t>.<corpo>")>
```

O servidor recusa assinatura errada, ausente ou com mais de 5 minutos de diferença, e ignora eventos repetidos pelo `id`.

### Ações

| `acao` do evento | O que acontece |
|---|---|
| `ativar` | Cliente novo: cria e avisa você. Cliente suspenso ou desativado: volta ao estado certo. |
| `atrasar` | `suspenso`. Com `AUTO_PROVISION`, o cliente recebe o aviso com o link da fatura; sem, você recebe a mensagem sugerida. |
| `desativar` | `desativado`, com a mensagem de despedida (mesma regra). |

## Painel do operador

```bash
npm run admin -- listar
npm run admin -- ver <id>
npm run admin -- criar-cliente --nome "Ana" --telefone 11999999999 [--email ana@exemplo.com]
npm run admin -- criar-instancia <id> [--enviar]
npm run admin -- codigo-pareamento <id> [telefone] [--enviar]
npm run admin -- ativar <id> [--enviar]
npm run admin -- suspender <id> [motivo]
npm run admin -- desativar <id> [motivo]
```

No Docker: `docker compose exec mcp node dist/admin/cli.js listar`.

- Nada sai para o cliente sem `--enviar`. Sem ele, o painel mostra a mensagem pronta para você copiar.
- `ativar` gera um token novo e mostra a URL do conector **uma única vez**. O servidor guarda só o hash. Perdeu? Rode `ativar` de novo (o token anterior deixa de valer).
- `ver` nunca mostra token, hash ou segredo do webhook.

## Mensagens prontas

Os textos de boas-vindas, conector pronto, cobrança em atraso, cancelamento e avisos ao operador ficam em `src/hosted/templates.ts`, em português, curtos e no tom da marca. Edite lá.

## Endereços por cliente

| O quê | Endereço |
|---|---|
| Conector | `https://<PUBLIC_URL>/mcp/<token>` (ou `/mcp` com `Authorization: Bearer <token>`) |
| Webhook do WhatsApp | `https://<PUBLIC_URL>/webhook/whatsapp/<id>.<segredo>` (configurado sozinho na criação da instância) |
| Agenda .ics | `https://<PUBLIC_URL>/agenda/<id>.<segredo>.ics` (o cliente pega pelo `listar_agenda`) |

## Dados

```text
DATA_DIR/
  hosted/clientes.json     cadastro, estado, hash do token, histórico de estados
  hosted/eventos.json      ids de eventos já processados
  clientes/<id>/...        dados de cada cliente (mesmos arquivos do modo local)
```

Backup: copie a pasta `DATA_DIR` inteira (o volume `mcp_data` no compose). Restaurar é devolver a pasta.

## Quando ligar o AUTO_PROVISION

Comece no manual para conferir os primeiros clientes. Ligue o automático quando:

1. A `ADMIN_INSTANCE` estiver conectada e estável (é ela que manda as boas-vindas).
2. Os textos de `templates.ts` estiverem do jeito que você quer.
3. Você tiver testado o fluxo inteiro com um pagamento real seu.

Mesmo no automático, você recebe um aviso a cada passo.
