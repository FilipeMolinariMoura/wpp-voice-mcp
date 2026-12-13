# Site e checkout do whatsapp-voice-mcp

A landing page do projeto e o checkout do plano Tudo pronto (de R$ 199 por R$ 49,90/mês, cobrado pelo Asaas).
O plano é vendido como conector: a pessoa cola um link no assistente de IA que já usa (Claude, ChatGPT e
outros) e fala com ele, por texto ou voz, para ler e mandar mensagens e áudios com a voz clonada dela.
HTML, CSS e JavaScript puros, sem build e sem dependências: abre em qualquer hospedagem estática.
As duas funções de `api/` rodam na Vercel (Node 20 ou mais novo) e só usam `fetch` e `node:crypto`.

```
landing/
├── index.html            a landing
├── obrigado.html         depois do checkout
├── termos.html           RASCUNHO, revisar com advogado
├── privacidade.html      RASCUNHO, revisar com advogado
├── 404.html
├── config.js             configuração pública: link de pagamento, limites, prazo, clientes, Prisma
├── css/site.css
├── js/site.js            demonstração, barra fixa, checkout, limites, carrossel de clientes
├── js/validacao.js       CPF/CNPJ, telefone, e-mail (usado no navegador E no servidor)
├── js/obrigado.js
├── assets/               logo, prévia social e fontes (Space Grotesk, JetBrains Mono, Caveat, licença OFL)
├── assets/icons/         logos de marcas (Simple Icons, CC0), só para indicar compatibilidade
├── assets/clientes/      logos de clientes, só tirados do site ou perfil oficial de cada um
├── api/assinar.js        POST /api/assinar
├── api/asaas-webhook.js  POST /api/asaas-webhook
├── api/_lib/             módulos internos (o "_" impede a Vercel de criar rota)
├── tests/                node --test, sem dependências
├── scripts/dev.mjs       servidor local, com Asaas de mentira opcional
├── scripts/definir-dominio.mjs
├── vercel.json           cabeçalhos de segurança (CSP), cache e bloqueio de arquivos internos
├── .htaccess             o mesmo para Hostinger (Apache/LiteSpeed)
└── .env.example
```

## Ver localmente

Precisa só do Node 20 ou mais novo.

```bash
cd landing
node scripts/dev.mjs --mock   # site + checkout com um Asaas de mentira, sem rede e sem chave
# abra http://localhost:3000
```

Com `--mock`, o botão "Assinar" abre o formulário, cria cliente e assinatura no Asaas falso e leva
para `obrigado.html`. Sem `--mock`, o servidor lê o `.env` (copie de `.env.example`) e fala com o
Asaas sandbox de verdade. O servidor local aplica a mesma CSP do `vercel.json`, então o que funcionar
aqui funciona lá.

Também dá para usar `npx vercel dev` dentro de `landing/`.

Testes:

```bash
node --test
```

## O que editar em `config.js`

Tudo o que muda com frequência fica num arquivo só, lido pelo navegador. Não coloque segredo aqui.

| Campo | O que é |
|---|---|
| `CHECKOUT_LINK` | Link de pagamento recorrente do Asaas (modo principal). Enquanto tiver `SEU_CODIGO`, é ignorado e os botões abrem o formulário do modo avançado |
| `API_ASSINAR` | Rota do modo avançado, padrão `/api/assinar` |
| `PRISMA_URL` | Destino dos links do Prisma (seção de upsell, dúvidas, rodapé e `obrigado.html`). Hoje `https://prismax.tech/` |
| `PRAZO_ATIVACAO_HORAS` | Prazo prometido entre o pagamento confirmado e o código de pareamento. Aparece nas dúvidas e em `obrigado.html` |
| `LIMITES` | Limites do plano. É o único lugar deles: o JS desenha a lista no cartão do plano e nas dúvidas. Mantenha igual às variáveis de ambiente do servidor |
| `CLIENTES` | Carrossel "Quem já usa". Cada cliente tem `exibir` (liga e desliga), `nicho`, `logo` (caminho em `assets/clientes/`, vazio mostra o nome em texto), `depoimento`, `autor` e `resultado`. Campo vazio não aparece. Só preencha depoimento e resultado reais e autorizados |

Logos de clientes: só do site ou do perfil oficial de cada empresa, salvos em `assets/clientes/`
(o JS recusa endereço de fora do site). Sem logo, o nome aparece em texto.

## Ícones de marcas

Os arquivos de `assets/icons/` são do projeto [Simple Icons](https://simpleicons.org/) 16.40.0
(licença CC0), copiados sem mudança no desenho, só com a cor oficial de cada marca aplicada em `fill`.
Ficam sobre um círculo claro para que os logos pretos apareçam no fundo escuro. Marcas que não estão
no Simple Icons (ChatGPT, Grok, Copilot, Outlook, Calendário da Apple, Manus, Recraft, Tencent,
Alibaba, Kokoro, Nuvemshop, Mercado Livre) aparecem só com o nome e um ícone genérico, nunca com um
logo improvisado. O rodapé e a seção de integrações dizem que as marcas são dos donos e servem só
para indicar compatibilidade. A lista de assistentes, com a documentação oficial de cada um, está em
`docs/assistentes.md`. Antes de incluir um assistente novo na parede, confirme na documentação
oficial que ele aceita conector MCP remoto (URL).

Exceção: a seção "Conectar no Claude / ChatGPT" (`app/src/sections/conectar-ia/icones.js`) usa o
símbolo oficial da OpenAI, tirado do pacote `@lobehub/icons-static-svg` (licença MIT), a pedido do
Filipe. O título dessa seção usa a fonte Anton (licença OFL), em `app/public/fonts/`.

## Dois jeitos de cobrar

| | Modo link (principal) | Modo integrado (avançado) |
|---|---|---|
| Onde roda | Qualquer hospedagem estática: Hostinger, GitHub Pages, Vercel | Vercel (precisa das funções de `api/`) |
| Como funciona | O botão leva para um link de pagamento de assinatura criado no painel do Asaas | Formulário próprio, a função cria cliente e assinatura e abre a fatura |
| Configuração | `CHECKOUT_LINK` no `config.js` | Variáveis de ambiente na Vercel |
| Ativação automática | Pelo webhook, se você hospedar a função em algum lugar | Pelo webhook |

Com `CHECKOUT_LINK` preenchido (e sem `SEU_CODIGO`), ele vence: todos os botões "Assinar" vão para o
link. Deixe vazio, ou com o exemplo, para usar o modo integrado.

Para criar o link no Asaas: Cobranças > Links de pagamento > Criar, tipo assinatura, valor 49,90,
periodicidade mensal, formas de pagamento Pix, boleto e cartão. Cole o endereço em `config.js`.
Na descrição do link, use exatamente `whatsapp-voice-mcp · Plano Hospedado (mensal)`: é assim que o
webhook reconhece as cobranças deste produto. Se a conta do Asaas só cobra este produto, também dá
para ligar `ASAAS_PROCESSAR_TODOS=true`. No link, configure o redirecionamento depois do pagamento
para `https://seudominio.com.br/obrigado.html`.

## Publicar na Vercel (modo integrado)

1. Na Vercel, **Add New > Project** e importe o repositório.
2. **Root Directory:** `landing`. **Framework Preset:** Other. Sem build command e sem output directory.
3. Em **Settings > Environment Variables**, cadastre as variáveis da tabela abaixo (primeiro com o
   sandbox, em Preview e Production).
4. Conecte o domínio em **Settings > Domains**.
5. Troque o marcador do domínio nas tags de compartilhamento e no sitemap, e faça commit:
   ```bash
   node scripts/definir-dominio.mjs https://seudominio.com.br
   ```
6. Recomendado: em **Storage**, adicione a integração **Upstash for Redis** (plano gratuito). Ela cria
   as variáveis `KV_REST_API_URL` e `KV_REST_API_TOKEN` (ou `UPSTASH_REDIS_REST_*`), que o código lê
   sozinho. Sem Redis, a idempotência do webhook e o limite por IP valem só dentro de cada instância.

| Variável | Obrigatória | O que é |
|---|---|---|
| `ASAAS_API_KEY` | sim | Chave de API. Sandbox começa com `$aact_hmlg_`, produção com `$aact_prod_` |
| `ASAAS_ENV` | sim | `sandbox` ou `production`. Escolhe `https://api-sandbox.asaas.com/v3` ou `https://api.asaas.com/v3` |
| `ASAAS_WEBHOOK_TOKEN` | sim | Token que você cria e cadastra no webhook (32 a 255 caracteres, sem espaço) |
| `SITE_URL` | sim | `https://seudominio.com.br`, sem barra no fim. Só essa origem pode chamar `/api/assinar` |
| `PLAN_VALUE` | não | Valor mensal, padrão `49.90` |
| `PROVISIONING_WEBHOOK_URL` | não | Sua automação (n8n, Make, servidor) que recebe as mudanças de conta |
| `PROVISIONING_SECRET` | se usar a URL | Segredo do HMAC que assina o que vai para a URL acima |
| `PROVISIONING_TIMEOUT_MS` | não | Tempo máximo esperando a automação, padrão 4000 |
| `ASAAS_CALLBACK` | não | `true` para o Asaas voltar para `/obrigado.html` depois do pagamento. O domínio do `SITE_URL` precisa estar cadastrado na conta do Asaas, senão a criação da assinatura falha |
| `ASAAS_LINKS_DO_PLANO` | no modo link | Ids dos links de pagamento recorrente do plano, separados por vírgula. A primeira cobrança é reconhecida pelo campo `paymentLink`; as mensalidades seguintes, pela assinatura que ela criou |
| `ASAAS_PROCESSAR_TODOS` | não | `true` se essa conta do Asaas só cobra este produto (desliga o filtro de eventos) |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | recomendado | Redis para idempotência e limite valerem entre instâncias |

Para gerar o token do webhook e o segredo do provisionamento:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

Nenhuma chave vai em arquivo. Tudo é lido de variáveis de ambiente.

## Publicar na Hostinger ou no GitHub Pages (só estático)

Sem funções, use o **modo link**:

1. Preencha `CHECKOUT_LINK` em `config.js`.
2. Rode `node scripts/definir-dominio.mjs https://seudominio.com.br`.
3. Envie para a pasta pública (`public_html` na Hostinger) os arquivos do site: os `.html`,
   `config.js`, `robots.txt`, `sitemap.xml`, `.htaccess` e as pastas `assets/`, `css/` e `js/`.
   Não envie `api/`, `tests/`, `scripts/` nem `.env`.

O `.htaccess` já traz a mesma CSP e os cabeçalhos de segurança do `vercel.json`. O GitHub Pages
não aceita cabeçalhos próprios, então lá o site funciona sem eles.

Se quiser ativação automática no modo link, publique só as funções na Vercel (ou em outro lugar
que rode Node) e aponte o webhook do Asaas para lá.

## Configurar o Asaas

Comece sempre pelo **sandbox** (conta separada em sandbox.asaas.com, dinheiro de mentira).

1. **Chave de API:** no painel do sandbox, em Integrações, gere uma chave de API. Copie na hora
   (o Asaas mostra uma vez só) e cadastre em `ASAAS_API_KEY` na Vercel, com `ASAAS_ENV=sandbox`.
2. **Webhook:** em Integrações > Webhooks, crie um webhook com:
   - **URL:** `https://seudominio.com.br/api/asaas-webhook`
   - **Token de autenticação:** o mesmo valor de `ASAAS_WEBHOOK_TOKEN`
   - **Versão da API:** v3
   - **Tipo de envio:** sequencial (mantém a ordem dos eventos; o código também se protege de
     eventos fora de ordem)
   - **E-mail:** o seu, para o Asaas avisar se a fila travar
   - **Eventos:** `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_OVERDUE`, `PAYMENT_REFUNDED`,
     `PAYMENT_CHARGEBACK_REQUESTED`, `SUBSCRIPTION_DELETED`, `SUBSCRIPTION_INACTIVATED`.
     Outros eventos são aceitos e ignorados, mas não precisam ser ligados.
3. **Teste ponta a ponta no sandbox:** assine pelo site com um CPF de teste válido, pague a fatura
   com os meios de teste do sandbox e confira em Integrações > Webhooks > Logs que o evento voltou 200.

### O que o checkout faz

`POST /api/assinar` recebe nome, e-mail, CPF/CNPJ, WhatsApp e o aceite dos termos e:

1. valida tudo de novo no servidor (CPF e CNPJ pelos dígitos verificadores, inclusive o CNPJ
   alfanumérico em vigor desde julho de 2026; telefone com DDD válido);
2. procura o cliente no Asaas pelo CPF/CNPJ e só reaproveita se o e-mail for o mesmo. Isso impede
   que alguém pendure uma assinatura no cadastro de outra pessoa digitando o CPF dela;
3. se esse cliente já tem assinatura ativa deste plano, devolve a fatura em aberto em vez de criar
   outra (clique duplo, botão voltar) ou avisa que já está tudo pago;
4. cria a assinatura `MONTHLY` de `PLAN_VALUE` com `billingType: UNDEFINED` (a pessoa escolhe Pix,
   boleto ou cartão na página da fatura), primeiro vencimento hoje no horário de Brasília,
   `externalReference` com o prefixo `wvm:hospedado:`;
5. busca a primeira cobrança em `/subscriptions/{id}/payments` e devolve o `invoiceUrl`. O navegador
   só abre endereços do próprio Asaas.

Proteções: CORS só para o `SITE_URL` (localhost também passa fora de produção), 5 tentativas por IP
a cada 10 minutos, campo-armadilha para robôs, corpo de até 16 KB.

### O que o webhook faz

`POST /api/asaas-webhook`:

- compara `asaas-access-token` com `ASAAS_WEBHOOK_TOKEN` em tempo constante; sem token configurado,
  recusa tudo;
- ignora eventos de outros produtos da mesma conta do Asaas (o webhook recebe tudo da conta). Conta
  como deste produto o evento com `externalReference` `wvm:hospedado:...`, com a descrição do plano
  ou de uma assinatura criada por `/api/assinar`;
- usa o `id` do evento como chave de idempotência: o Asaas entrega "pelo menos uma vez";
- não deixa um evento mais velho desfazer um estado mais novo;
- atualiza o estado da conta (`ativa`, `em_atraso`, `inativa`) e chama o gancho de provisionamento
  só quando o estado muda (CONFIRMED seguido de RECEIVED da mesma cobrança não dispara duas vezes);
- se o gancho falhar, solta a trava e responde 502 para o Asaas reenviar. Atenção: 15 falhas
  seguidas pausam a fila desse webhook no Asaas; o Asaas avisa por e-mail e você reativa no painel.

| Evento | Estado da conta | `acao` no gancho |
|---|---|---|
| `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED` | `ativa` | `ativar` |
| `PAYMENT_OVERDUE` | `em_atraso` | `atrasar` |
| `PAYMENT_REFUNDED`, `PAYMENT_CHARGEBACK_REQUESTED`, `SUBSCRIPTION_DELETED`, `SUBSCRIPTION_INACTIVATED` | `inativa` | `desativar` |

### O gancho de provisionamento

Quando a conta muda de estado, a função faz `POST` em `PROVISIONING_WEBHOOK_URL` com:

```json
{
  "versao": 1,
  "id": "evt_...",
  "evento": "PAYMENT_CONFIRMED",
  "acao": "ativar",
  "status": "ativa",
  "ocorridoEm": "2026-12-12 10:00:00",
  "cliente": { "asaasId": "cus_...", "nome": "...", "email": "...", "telefone": "11912345678" },
  "assinatura": { "id": "sub_...", "valor": null },
  "pagamento": { "id": "pay_...", "valor": 49.9, "status": "CONFIRMED", "vencimento": "2026-12-12", "invoiceUrl": "https://..." }
}
```

Nome, e-mail e telefone vêm de uma consulta ao Asaas, só na ativação. Cabeçalhos:
`X-WVM-Event-Id` e `X-WVM-Signature: t=<unix>,v1=<hex>`, onde `v1` é o HMAC-SHA256 de
`` `${t}.${corpo_cru}` `` com `PROVISIONING_SECRET`. No n8n, um nó Code (JavaScript) confere assim:

```js
const crypto = require("crypto");
// Com "Raw Body" ligado no nó Webhook, o corpo cru chega como binário (base64).
const corpo = Buffer.from($input.first().binary.data.data, "base64").toString("utf8");
const [t, v1] = $json.headers["x-wvm-signature"].split(",").map((p) => p.split("=")[1]);
const esperado = crypto.createHmac("sha256", $env.PROVISIONING_SECRET).update(`${t}.${corpo}`).digest("hex");
const ok = Math.abs(Date.now() / 1000 - Number(t)) < 300 &&
  crypto.timingSafeEqual(Buffer.from(esperado, "hex"), Buffer.from(v1, "hex"));
if (!ok) throw new Error("assinatura inválida");
return $input.all();
```

Ligue a opção "Raw Body" no nó Webhook do n8n: a assinatura vale para os bytes exatos recebidos,
não para o JSON reformatado. O caminho do binário pode mudar entre versões do n8n; confira no
painel de execução. A mesma verificação está pronta em `api/_lib/provisionamento.js` (`verificarAssinatura`).
Use o `id` do evento para deixar a sua automação idempotente também.

## Ir para produção

1. Crie a chave de API na conta de **produção** do Asaas (conta aprovada, com documentos enviados).
2. Na Vercel, em Production: `ASAAS_API_KEY` de produção, `ASAAS_ENV=production`, `SITE_URL` final.
   Chave e ambiente precisam bater: chave de sandbox na URL de produção dá 401.
3. Crie o webhook de novo **na conta de produção**, com um token novo, e atualize `ASAAS_WEBHOOK_TOKEN`.
4. Faça um deploy novo (variáveis só valem a partir do próximo deploy).
5. Faça uma compra real de R$ 49,90, confira a ativação e estorne pelo painel.

## Checklist antes de publicar

- [ ] `SEU_DOMINIO` trocado (`node scripts/definir-dominio.mjs ...`) e prévia social testada (por exemplo, no depurador de compartilhamento do Facebook ou colando o link no WhatsApp).
- [ ] Termos e política de privacidade revisados por advogado, campos entre colchetes preenchidos e o aviso "RASCUNHO" retirado.
- [ ] Processo de reembolso dos 7 dias (CDC, art. 49) e de cancelamento definido: quem faz, por qual canal, em quanto tempo.
- [ ] Modo de checkout escolhido: `CHECKOUT_LINK` preenchido ou variáveis da Vercel cadastradas.
- [ ] `ASAAS_WEBHOOK_TOKEN` forte, igual no Asaas e na Vercel. Webhook com os eventos da lista.
- [ ] Redis (Upstash) ligado.
- [ ] Gancho de provisionamento testado: a conta ativa de verdade depois do pagamento e é pausada em `desativar`.
- [ ] Teste ponta a ponta no sandbox, depois uma compra real com estorno.
- [ ] Os passos de `obrigado.html` batem com o seu processo de ativação, e `PRAZO_ATIVACAO_HORAS` está preenchido em `config.js`.
- [ ] `LIMITES` em `config.js` iguais aos limites configurados no servidor.
- [ ] Clientes do carrossel conferidos (nome, nicho, `exibir`), logos oficiais salvos em `assets/clientes/` se quiser logo em vez de texto.
- [ ] Textos que dependem de decisão sua conferidos: "Direto com quem faz o projeto" (comparação), prazos de suspensão, de exclusão e da voz nos termos.
- [ ] Antes dos anúncios: a lista de assistentes conferida com `docs/assistentes.md` (o conector personalizado do ChatGPT está documentado para os planos Business e Enterprise/Edu, e o do Gemini só para contas pessoais nos Estados Unidos).
- [ ] Se adicionar analytics ou pixel (por exemplo, o pixel da Meta para os anúncios): atualizar a seção de cookies da privacidade e liberar o domínio na CSP (`vercel.json` e `.htaccess`). O `js/site.js` já empurra eventos para `window.dataLayer` se ele existir (`checkout_inicio`, `checkout_fatura`, `demo_aprovar`, `prisma_clique`).

## Espaços reservados no site

- `CHECKOUT_LINK` com `SEU_CODIGO` e `PRAZO_ATIVACAO_HORAS` com `[PRAZO]` em `config.js`.
- Depoimentos, resultados e logos dos clientes: campos vazios em `CLIENTES`, no `config.js`. Só com conteúdo real e autorizado.
- `[E-MAIL DE CONTATO]` em `obrigado.html`.
- `[AMOSTRA DE ÁUDIO]`: comentário na seção "Sua voz" para um `<audio>` de exemplo.
- `[...]` nos termos e na privacidade: nome ou razão social, CPF/CNPJ, endereço, e-mails, prazos e fornecedores.

## Documentação do Asaas consultada (dezembro de 2026)

- Autenticação, URLs de sandbox e produção, `access_token`, User-Agent: https://docs.asaas.com/docs/authentication-2
- Criar assinatura (`POST /v3/subscriptions`, campos, `billingType`, `cycle`, `callback`): https://docs.asaas.com/reference/create-new-subscription.md
- Listar clientes (`GET /v3/customers`, filtro `cpfCnpj`): https://docs.asaas.com/reference/listar-clientes.md
- Cadastro de clientes (`POST /v3/customers`, duplicados): https://docs.asaas.com/docs/criando-um-cliente
- Cobranças de uma assinatura (`GET /v3/subscriptions/{id}/payments`): https://docs.asaas.com/reference/listar-cobrancas-de-uma-assinatura
- Receber eventos (cabeçalho `asaas-access-token`, idempotência pelo `id`, responder 200 rápido): https://docs.asaas.com/docs/receba-eventos-do-asaas-no-seu-endpoint-de-webhook
- Eventos de cobrança: https://docs.asaas.com/docs/webhook-para-cobrancas
- Eventos de assinatura: https://docs.asaas.com/docs/eventos-para-assinaturas
- Criar webhook (token de 32 a 255 caracteres, envio sequencial ou não): https://docs.asaas.com/docs/criar-novo-webhook-pela-api
- Funções Node na Vercel (`export default { fetch }`, ESM com `"type": "module"`): https://vercel.com/docs/functions/runtimes/node-js
