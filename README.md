<p align="center">
  <a href="https://wpp.prismax.tech/assinar"><img src="assets/banner.png" alt="WhatsApp Voice MCP: seu WhatsApp no Claude e no ChatGPT, com a sua voz. R$ 49,90/mês" width="100%"></a>
</p>

<h1 align="center">WhatsApp Voice MCP</h1>

<p align="center">
  <b>Seu WhatsApp, do seu jeito, com a sua voz.</b><br>
  Um servidor MCP que transforma o assistente que você já usa num assistente dentro do seu WhatsApp:
  lê e resume conversas, escreve como você, manda áudio com a sua voz, cuida da agenda e atende clientes.
  E nada sai em seu nome sem você dizer "pode mandar".
</p>

<p align="center">
  <a href="https://github.com/FilipeMolinariMoura/wpp-voice-mcp/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/FilipeMolinariMoura/wpp-voice-mcp/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="Licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-FF5A1F"></a>
  <img alt="Node 20+" src="https://img.shields.io/badge/node-20%2B-339933?logo=nodedotjs&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-estrito-3178C6?logo=typescript&logoColor=white">
  <img alt="MCP" src="https://img.shields.io/badge/MCP-stdio%20%2B%20HTTP-B7A4FF">
  <img alt="38 ferramentas" src="https://img.shields.io/badge/ferramentas-38-FF8A5C">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-pronto-2496ED?logo=docker&logoColor=white">
  <img alt="pt-BR" src="https://img.shields.io/badge/feito%20para-pt--BR-009C3B">
</p>

<p align="center">
  <a href="https://wpp.prismax.tech/assinar"><img alt="Assinar o Tudo pronto: R$ 49,90/mês" src="https://img.shields.io/badge/Tudo%20pronto-R%24%2049%2C90%2Fm%C3%AAs%20%E2%86%92%20assinar-7C4DFF?style=for-the-badge"></a>
  <a href="https://wpp.prismax.tech"><img alt="Site" src="https://img.shields.io/badge/site-wpp.prismax.tech-17141F?style=for-the-badge"></a>
</p>

<p align="center">
  <b>Não quer instalar nada?</b> No plano <a href="https://wpp.prismax.tech/assinar"><b>Tudo pronto</b></a> você assina, lê o QR Code
  e cola o link no Claude ou no ChatGPT. Pix, cartão ou boleto, de <s>R$ 199</s> por <b>R$ 49,90/mês</b>.
</p>

<p align="center">
  <a href="#dois-caminhos">Dois caminhos</a> ·
  <a href="#recursos">Recursos</a> ·
  <a href="#ferramentas">Ferramentas</a> ·
  <a href="#auto-hospedar-em-10-minutos">Auto-hospedar</a> ·
  <a href="#conectar-no-seu-assistente">Conectar</a> ·
  <a href="#riscos-e-boas-práticas">⚠️ Riscos e boas práticas</a> ·
  <a href="#english-summary">English</a>
</p>

> **Antes de começar:** este projeto usa uma API não oficial do WhatsApp (Evolution API ou uazapi).
> Funciona muito bem para uso pessoal e atendimento de quem já fala com você, mas existe risco de
> bloqueio do número se usado para disparo em massa ou spam. Leia
> [Riscos e boas práticas](#riscos-e-boas-práticas) antes de ligar o envio em massa ou o atendente automático.

---

## Não quer instalar nada? Assine o Tudo pronto

<p align="center">
  <a href="https://wpp.prismax.tech/assinar"><img src="assets/site-tudo-pronto.png" alt="Site do WhatsApp Voice MCP: assine o plano Tudo pronto por R$ 49,90/mês" width="100%"></a>
</p>

Rodar o código aberto pede servidor, Docker, Evolution API e chaves de voz. No **Tudo pronto** a gente cuida de tudo
e você só usa:

1. **Assina** em [wpp.prismax.tech/assinar](https://wpp.prismax.tech/assinar), com Pix, cartão ou boleto.
2. **Lê o QR Code** com o WhatsApp do celular, como no WhatsApp Web.
3. **Liga no seu assistente** e pede: _"resume minhas conversas de hoje"_.
   - **Claude (site, computador, celular):** adicione um conector personalizado com `https://mcp.prismax.tech/mcp` e entre com o e-mail da assinatura.
   - **Claude Code ou Cowork:** instale o plugin deste repositório, com a versão completa (com voz):

     ```
     /plugin marketplace add FilipeMolinariMoura/wpp-voice-mcp
     /plugin install whatsapp-voice@prismax
     ```

   - **Diretório do Claude:** a versão essencial (_WhatsApp Inbox Assistant_), que só lê e prepara respostas, sem voz nem envio. Detalhes em [wpp.prismax.tech/inbox](https://wpp.prismax.tech/inbox).

| Incluso no Tudo pronto | |
|---|---|
| WhatsApp conectado e mantido no nosso servidor | ✅ |
| Sua voz clonada (20.000 caracteres de áudio por mês) | ✅ |
| Atendente de IA com a base do seu negócio (500 respostas por mês) | ✅ |
| Imagens (30) e vídeos curtos (2) gerados por mês | ✅ |
| Limites de envio que protegem o seu número | ✅ |
| Rascunho antes de enviar: nada sai sem você aprovar | ✅ |
| Funciona no Claude, ChatGPT, Gemini, Cursor, n8n e outros | ✅ |
| **Preço de lançamento** | ~~R$ 199~~ **R$ 49,90/mês** |
| Garantia | 7 dias, reembolso integral |
| Fidelidade | Nenhuma, cancela quando quiser |

<p align="center">
  <a href="https://wpp.prismax.tech/assinar"><img alt="Assinar o Tudo pronto por R$ 49,90/mês" src="https://img.shields.io/badge/Assinar%20o%20Tudo%20pronto-R%24%2049%2C90%2Fm%C3%AAs%20%E2%86%92-7C4DFF?style=for-the-badge"></a>
</p>

<p align="center">
  Gostou do projeto? <a href="https://github.com/FilipeMolinariMoura/wpp-voice-mcp/stargazers">Deixe uma ⭐</a>, ajuda muito.
  Feito por <a href="https://wpp.prismax.tech/sobre">Filipe Molinari</a> ·
  <a href="https://www.instagram.com/femmolinari/">Instagram</a> ·
  <a href="https://www.linkedin.com/in/filipe-molinari-8814b22bb/">LinkedIn</a>
</p>

---

## Funciona com

O mesmo conector serve para qualquer assistente que aceite um servidor MCP remoto (uma URL) ou local.
As marcas abaixo aparecem só como "funciona com": nenhuma delas é parceira nem endossa o projeto.

### Assistentes que conectam

<p>
  <img alt="Claude" src="https://img.shields.io/badge/Claude-funciona%20com-D97757?logo=claude&logoColor=white">
  <img alt="ChatGPT" src="https://img.shields.io/badge/ChatGPT-Business%20e%20Enterprise-412991?logo=openai&logoColor=white">
  <img alt="Gemini" src="https://img.shields.io/badge/Gemini-funciona%20com-8E75B2?logo=googlegemini&logoColor=white">
  <img alt="Grok" src="https://img.shields.io/badge/Grok-funciona%20com-000000?logo=x&logoColor=white">
  <img alt="Le Chat" src="https://img.shields.io/badge/Le%20Chat-funciona%20com-FA520F?logo=mistralai&logoColor=white">
  <img alt="Perplexity" src="https://img.shields.io/badge/Perplexity-funciona%20com-1FB8CD?logo=perplexity&logoColor=white">
  <img alt="Manus" src="https://img.shields.io/badge/Manus-funciona%20com-222222">
  <img alt="Copilot Studio" src="https://img.shields.io/badge/Copilot%20Studio-funciona%20com-0078D4">
  <img alt="Cursor" src="https://img.shields.io/badge/Cursor-funciona%20com-000000?logo=cursor&logoColor=white">
  <img alt="VS Code" src="https://img.shields.io/badge/GitHub%20Copilot%20no%20VS%20Code-funciona%20com-007ACC?logo=githubcopilot&logoColor=white">
  <img alt="Windsurf" src="https://img.shields.io/badge/Windsurf-funciona%20com-09B6A2">
  <img alt="LM Studio" src="https://img.shields.io/badge/LM%20Studio-funciona%20com-4338CA">
  <img alt="n8n" src="https://img.shields.io/badge/n8n-funciona%20com-EA4B71?logo=n8n&logoColor=white">
  <img alt="Make" src="https://img.shields.io/badge/Make-funciona%20com-6D00CC?logo=make&logoColor=white">
  <img alt="Zapier" src="https://img.shields.io/badge/Zapier-funciona%20com-FF4F00?logo=zapier&logoColor=white">
</p>

Planos, países e caminhos de menu de cada assistente estão em **[docs/assistentes.md](docs/assistentes.md)**
(com o link oficial de cada um). Resumo honesto: Claude aceita conector personalizado até no plano gratuito;
no ChatGPT, a documentação oficial fala em Business e Enterprise; o Gemini, por enquanto, só nos EUA e em inglês.

### Serviços integrados

<p>
  <img alt="WhatsApp" src="https://img.shields.io/badge/WhatsApp-seu%20n%C3%BAmero-25D366?logo=whatsapp&logoColor=white">
  <img alt="Evolution API" src="https://img.shields.io/badge/Evolution%20API-padr%C3%A3o-0F172A">
  <img alt="uazapi" src="https://img.shields.io/badge/uazapi-opcional-1A1823">
  <img alt="ElevenLabs" src="https://img.shields.io/badge/ElevenLabs-voz%20clonada-000000?logo=elevenlabs&logoColor=white">
  <img alt="Fish Audio" src="https://img.shields.io/badge/Fish%20Audio-voz-1A1823">
  <img alt="Kokoro" src="https://img.shields.io/badge/Kokoro-voz%20local%20gr%C3%A1tis-FF5A1F">
  <img alt="Whisper" src="https://img.shields.io/badge/Whisper-transcri%C3%A7%C3%A3o%20local-412991">
  <img alt="OpenRouter" src="https://img.shields.io/badge/OpenRouter-texto%2C%20imagem%20e%20v%C3%ADdeo-6467F2?logo=openrouter&logoColor=white">
  <img alt="Google Agenda" src="https://img.shields.io/badge/Google%20Agenda-.ics-4285F4?logo=googlecalendar&logoColor=white">
  <img alt="Apple Calendário" src="https://img.shields.io/badge/Apple%20Calend%C3%A1rio-.ics-000000?logo=apple&logoColor=white">
  <img alt="Outlook" src="https://img.shields.io/badge/Outlook-.ics-0078D4">
  <img alt="Docker" src="https://img.shields.io/badge/Docker-compose-2496ED?logo=docker&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Evolution-4169E1?logo=postgresql&logoColor=white">
  <img alt="Redis" src="https://img.shields.io/badge/Redis-Evolution-FF4438?logo=redis&logoColor=white">
  <img alt="Caddy" src="https://img.shields.io/badge/Caddy-https%20autom%C3%A1tico-1F88C0?logo=caddy&logoColor=white">
</p>

Modelos de imagem e vídeo usados pelo OpenRouter (troque por qualquer outro do catálogo):

<p>
  <img alt="Gemini 3.6 Flash" src="https://img.shields.io/badge/atendente-Gemini%203.6%20Flash-8E75B2?logo=googlegemini&logoColor=white">
  <img alt="Seedream 4.5" src="https://img.shields.io/badge/imagem-Seedream%204.5-3C8CFF?logo=bytedance&logoColor=white">
  <img alt="Seedance 2.0" src="https://img.shields.io/badge/v%C3%ADdeo-Seedance%202.0-3C8CFF?logo=bytedance&logoColor=white">
  <img alt="Veo 3.1" src="https://img.shields.io/badge/v%C3%ADdeo%20com%20som-Veo%203.1-4285F4?logo=google&logoColor=white">
</p>

---

## O que é

Você pede no assistente, em português e do jeito que falaria com uma pessoa:

```text
Você: Resume o que o pessoal falou no grupo da obra hoje e me diz se alguém pediu alguma coisa pra mim.
Você: Manda um áudio pra Carla dizendo que o orçamento sai amanhã até meio-dia.
Você: Marca com o Beto quinta às 15h e avisa ele.
Você: Gera uma imagem do cardápio de sábado e manda no grupo dos clientes.
```

O assistente usa as ferramentas deste servidor para ler o WhatsApp, preparar o rascunho no seu estilo,
gravar o áudio com a sua voz e, **só depois que você aprovar**, enviar.

<p align="center">
  <!-- TODO: gravar a demo e salvar em assets/demo.gif -->
  <img src="assets/demo.gif" alt="Demonstração: pedido no assistente e mensagem chegando no WhatsApp" width="720">
</p>

## Casos de uso

- **Profissional ocupado:** "o que eu perdi?" vira um resumo das conversas não lidas, com os áudios já transcritos.
- **Dono de pequeno negócio:** atendente que responde dúvidas frequentes com base no que você cadastrou (preços, horários, endereço), em modo rascunho até você confiar.
- **Quem prefere falar a digitar:** você dita, o assistente escreve no seu jeito e manda como áudio com a sua voz.
- **Agenda pelo WhatsApp:** marca, move e cancela compromissos, avisa o contato e te lembra antes. A agenda aparece no Google Agenda, Apple ou Outlook por um link .ics.
- **Conteúdo rápido:** gera a imagem da promoção ou um vídeo curto e manda para quem pediu.
- **Recado para a lista certa:** aviso para clientes que pediram para receber, com o primeiro nome de cada um, no ritmo de uma pessoa digitando.

## Recursos

| Área | O que faz |
|---|---|
| 📥 Ler | Conversas recentes, não lidas, histórico de um contato ou grupo. Áudios transcritos, fotos visíveis para o assistente, PDFs e vídeos abertos por código (`#a1b2c3`). |
| ✍️ Escrever como você | Aprende seu estilo nas mensagens que você mandou (tamanho, emojis, "kkkk", "vc", saudações, despedidas) e entrega o perfil para os rascunhos. |
| 🎙️ Sua voz | Áudio com voz clonada (ElevenLabs, com seu consentimento), vozes gratuitas locais (Kokoro) ou Fish Audio. Aparece "gravando áudio..." antes. |
| ✅ Você aprova | Todo envio vira rascunho com destinatário e texto exatos. Só sai com `confirmar_envio`. Dá para agendar, listar e cancelar. |
| 🚦 Ritmo humano | Limite por hora e por dia, intervalo com variação e "digitando..." proporcional ao tamanho. Lote que passa do limite continua sozinho depois. |
| 📅 Agenda | Criar, listar, mover e cancelar compromissos, detecção de conflito, lembretes no seu WhatsApp e feed .ics privado. |
| 🧠 Base de conhecimento | Seu perfil e do negócio, textos, links (com proteção contra acesso a rede interna) e PDFs. Busca local, sem enviar seus documentos para terceiros. |
| 🤖 Atendente | Responde clientes pelo webhook do WhatsApp, em modo rascunho (você aprova) ou automático (horário e lista de contatos que você define). Passa para você quando a pessoa pede um humano, e diz a verdade se perguntarem se é robô. |
| 🎨 Imagem e vídeo | Gera pelo OpenRouter (Seedream, Seedance, Veo e outros) e envia pelo WhatsApp. |
| 🗒️ Anotações | Notas por contato que o assistente consulta antes de responder. |
| 📊 Consumo | Medidor mensal de voz, atendente, imagens, vídeos e envios, com limites por plano. |
| 🏢 Vários números | Pessoal e loja no mesmo servidor, escolhidos por apelido. |
| ☁️ Modo hospedado | Multi-cliente com token por cliente, provisionamento assinado vindo do pagamento e painel de linha de comando para o operador. |

## Dois caminhos

| | **Open source** | **Tudo pronto** |
|---|---|---|
| Para quem | Quem sabe usar terminal e Docker | Quem só quer usar, pessoa física ou empresa |
| Preço | Grátis (MIT). Você paga só as APIs que escolher | ~~R$ 199~~ **R$ 49,90/mês** (preço de lançamento) |
| WhatsApp | Você sobe a Evolution API no mesmo `docker compose` | Instância gerenciada: você só lê o QR Code ou digita o código de pareamento |
| Voz | Kokoro local (grátis), Fish Audio ou ElevenLabs com a sua chave | Sua voz clonada em alta qualidade, com seu consentimento |
| Conector | Você gera o token e configura | Você recebe a URL pronta e um guia para o seu assistente |
| Recursos | Todos os módulos do código | Todos, com limites mensais do plano |
| Como começar | [Auto-hospedar em 10 minutos](#auto-hospedar-em-10-minutos) | [Assinar o Tudo pronto][landing] |

[landing]: https://wpp.prismax.tech/assinar

## Arquitetura

```mermaid
flowchart LR
  subgraph Assistente["Seu assistente (Claude, ChatGPT, Gemini, Grok, Cursor, n8n...)"]
    U["Você pede em português"]
  end
  U -- "MCP (stdio ou HTTP)" --> S["whatsapp-voice-mcp"]
  S --> O["Caixa de saída<br/>rascunho · confirmação · agendamento"]
  O --> R["Ritmo de envio<br/>limites · digitando..."]
  R --> W["Evolution API ou uazapi"]
  W <--> WA(("Seu WhatsApp"))
  S --> V["Voz: ElevenLabs · Fish · Kokoro"]
  S --> T["Transcrição: ElevenLabs · Whisper"]
  S --> OR["OpenRouter: atendente · imagem · vídeo"]
  S --> K["Base de conhecimento<br/>busca local"]
  S --> A["Agenda + feed .ics"]
  WA -- "webhook de mensagens" --> S
  S --> D[("DATA_DIR<br/>JSON + auditoria")]
```

Detalhes de módulos, dados e decisões em **[docs/arquitetura.md](docs/arquitetura.md)**.

## Ferramentas

38 ferramentas, todas com nome e descrição em português e com anotações de leitura ou escrita para o assistente pedir confirmação.

| Grupo | Ferramentas |
|---|---|
| WhatsApp | `listar_numeros`, `conectar_whatsapp`, `conversas_recentes`, `ler_conversa`, `ver_midia`, `buscar_contato` |
| Enviar | `enviar_texto`, `enviar_audio`, `enviar_arquivo`, `enviar_em_massa` |
| Rascunhos | `confirmar_envio` (com `agendar_para`), `descartar_rascunho`, `listar_rascunhos`, `listar_agendados`, `cancelar_agendado` |
| Você | `aprender_meu_estilo`, `meu_estilo`, `anotar_contato`, `ver_anotacoes`, `status` |
| Voz | `listar_vozes`, `escolher_voz`, `clonar_minha_voz` |
| Agenda | `criar_compromisso`, `listar_agenda`, `mover_compromisso`, `cancelar_compromisso` |
| Base de conhecimento | `definir_meu_perfil`, `base_adicionar`, `base_buscar`, `base_listar`, `base_remover` |
| Atendente | `configurar_atendente`, `status_atendente`, `pausar_atendente` |
| Mídia | `gerar_imagem`, `gerar_video`, `listar_modelos_midia` |

Recursos MCP: `estilo://meu`, `perfil://meu`, `base://documentos` e `base://documento/{id}`.

Receitas de pedidos prontos para copiar em **[docs/receitas.md](docs/receitas.md)**.

## Vozes

| Provedor | Custo | Qualidade em pt-BR | Clona a sua voz |
|---|---|---|---|
| **Kokoro** (local, perfil `kokoro`) | Grátis, roda na sua máquina | Boa (vozes `pf_dora`, `pm_alex`, `pm_santa`) | Não |
| **Fish Audio** | Plano gratuito disponível | Muito boa | Pelo painel deles |
| **ElevenLabs** | Pago, com a sua chave | Excelente | Sim, com `clonar_minha_voz` |

A clonagem só aceita a **sua** voz: exige `consentimento: true` e usa só áudios que você mandou para você mesmo
(ou um arquivo seu). Áudios de contatos são recusados. Guia completo em **[docs/vozes.md](docs/vozes.md)**.

## Auto-hospedar em 10 minutos

Pré-requisitos: Docker com Compose e um número de WhatsApp para conectar.

```bash
git clone https://github.com/FilipeMolinariMoura/wpp-voice-mcp.git
cd whatsapp-voice-mcp
cp .env.example .env
```

Abra o `.env` e preencha pelo menos:

```dotenv
EVOLUTION_API_KEY=   # openssl rand -hex 24
POSTGRES_PASSWORD=   # openssl rand -hex 16
MCP_AUTH_TOKEN=      # openssl rand -hex 32
OWNER_NAME=Seu Nome
OWNER_PHONE=5511999999999
TTS_PROVIDER=openai  # Kokoro local; troque por elevenlabs ou fish se quiser
STT_PROVIDER=openai  # Whisper local
```

Suba:

```bash
docker compose --profile kokoro --profile whisper up -d
curl http://127.0.0.1:8787/healthz
```

Conecte o WhatsApp pelo próprio assistente: peça **"conecta meu WhatsApp, apelido pessoal, telefone 5511999999999"**
(a ferramenta `conectar_whatsapp` cria a instância e devolve o código de pareamento ou o QR Code).

Quer acessar de fora com https? Defina `DOMAIN` e `PUBLIC_URL` no `.env` e use o perfil `caddy`
(veja `Caddyfile.example`). Para o atendente, aponte o webhook da Evolution para
`https://SEU_DOMINIO/webhook/whatsapp/<WEBHOOK_SECRET>`.

### Sem Docker (desenvolvimento)

```bash
npm ci
npm run build
npm start             # stdio, para apps de desktop
npm run start:http    # HTTP em :8787
```

`pdftotext` (poppler-utils) e `ffmpeg` são usados para ler PDFs e vídeos. A imagem Docker já traz os dois.

## Conectar no seu assistente

**HTTP (conector remoto):** use a URL `https://SEU_DOMINIO/mcp` com o cabeçalho
`Authorization: Bearer <MCP_AUTH_TOKEN>`. Assistentes que não deixam configurar cabeçalho aceitam o token no caminho:
`https://SEU_DOMINIO/mcp/<token>` (trate essa URL como senha).

**stdio (app de desktop):** exemplo de configuração de cliente MCP:

```json
{
  "mcpServers": {
    "whatsapp": {
      "command": "node",
      "args": ["/caminho/whatsapp-voice-mcp/dist/index.js"],
      "env": {
        "EVOLUTION_URL": "http://127.0.0.1:8080",
        "EVOLUTION_API_KEY": "sua-chave",
        "OWNER_PHONE": "5511999999999",
        "TTS_PROVIDER": "openai",
        "OPENAI_TTS_URL": "http://127.0.0.1:8880/v1"
      }
    }
  }
}
```

Onde colar em cada assistente: **[docs/assistentes.md](docs/assistentes.md)**.

## Segurança

- **Confirmação por padrão:** `CONFIRMATION_MODE=draft`. O assistente mostra destinatário e conteúdo, você aprova, aí sai.
- **Token obrigatório no HTTP**, comparado em tempo constante. No modo hospedado, cada cliente tem o próprio token, guardado só como hash (SHA-256).
- **Sem sessão no servidor HTTP**, CORS desligado por padrão, limite de tamanho de corpo e desligamento gracioso.
- **Webhooks com segredo no caminho** e provisionamento com assinatura HMAC-SHA256 e janela de 5 minutos contra repetição.
- **Links da base de conhecimento** passam por proteção contra SSRF (bloqueia rede interna, metadados de nuvem e DNS rebinding).
- **Auditoria** em JSONL sem o texto das mensagens (só tamanho e hash).
- **Listas de permitidos e bloqueados**, `DRY_RUN` para testar sem enviar nada.
- Dados ficam em `DATA_DIR`, com arquivos gravados de forma atômica e permissão 0600.

Como reportar uma falha: **[SECURITY.md](SECURITY.md)**.

## Limites

- **Limites de envio** padrão: 30 por hora e 200 por dia por número, com 4 s de intervalo mais variação. Configuráveis.
- **Plano Tudo pronto**, por mês: 20.000 caracteres de áudio com voz clonada (cerca de 20 minutos), 500 respostas do atendente, 30 imagens e 2 vídeos curtos. Envios seguem os limites acima.
- **Grupos:** o atendente não responde grupos por padrão.
- **uazapi:** alguns campos da API não foram conferidos na documentação pública (marcados no código). A Evolution API é o caminho principal e testado.
- **Gemini e ChatGPT** têm restrições de plano ou país para conector personalizado (veja [docs/assistentes.md](docs/assistentes.md)).

## Roadmap

- [ ] OAuth 2.1 no conector (para assistentes que exigem login em vez de token)
- [ ] Provedor para a API oficial do WhatsApp (Cloud API), para quem precisa de número verificado
- [ ] Painel web do operador para o modo hospedado
- [ ] Sincronização de agenda em duas vias (hoje o .ics é só leitura)
- [ ] Mais idiomas além do português do Brasil

## Riscos e boas práticas

Sem drama, mas sem esconder:

- **API não oficial.** Evolution API e uazapi conversam com o WhatsApp como o WhatsApp Web. Não é a API oficial da Meta. O número pode ser restrito ou banido, principalmente com volume alto, mensagens para quem não te conhece ou muitas denúncias.
- **O que costuma dar certo:** responder quem te procurou, mandar para quem já conversa com você, manter o ritmo padrão, usar `enviar_em_massa` só para listas que pediram para receber e oferecer um jeito de sair.
- **O que costuma dar errado:** lista comprada, disparo frio, mesmo texto para centenas de pessoas em minutos, número novo começando já com volume.
- **Atendente automático:** comece em modo rascunho, cadastre bem a base de conhecimento e só depois ligue o automático, com horário e lista de contatos. Ele não inventa preço nem fecha negócio: na dúvida, passa para você.
- **Voz clonada:** só a sua, com seu consentimento explícito. O servidor pega amostras só da conversa com você mesmo e recusa áudios de contatos; se mandar um arquivo, ele precisa ser da sua voz.
- **Privacidade:** suas conversas passam pelos provedores que você ligar (voz, transcrição, OpenRouter). Escolha os locais (Kokoro e Whisper) se preferir que nada saia da sua máquina.

Guia completo, com números de referência para aquecer um número novo: **[docs/boas-praticas.md](docs/boas-praticas.md)**.

## Contribuir

Issues e pull requests são bem-vindos. Veja **[CONTRIBUTING.md](CONTRIBUTING.md)** e o **[CHANGELOG.md](CHANGELOG.md)**.

```bash
npm ci
npm run check   # tipos, lint, formatação e testes
```

## Licença e autor

[MIT](LICENSE) © Filipe Molinari ([@FilipeMolinariMoura](https://github.com/FilipeMolinariMoura)).

WhatsApp é marca da Meta. Os demais nomes e logos pertencem aos seus donos e aparecem só para indicar compatibilidade.

---

## English summary

**WhatsApp Voice MCP** is an open source MCP server (TypeScript, MIT) that turns any MCP client into an assistant inside your own WhatsApp number. It reads and summarizes chats (voice notes transcribed, photos, PDFs and videos), drafts replies in your writing style, sends voice notes with your cloned voice (ElevenLabs, with consent) or free local voices (Kokoro), manages a calendar with WhatsApp reminders and a private .ics feed, runs an AI front desk grounded on your own knowledge base (draft or automatic mode, with human handoff), and generates images and videos through OpenRouter.

Every outgoing message is a draft until you approve it, with per-hour and per-day limits and human-like typing. It ships with stdio and stateless streamable HTTP transports, Docker Compose (Evolution API, Postgres, Redis, optional Kokoro, Whisper and Caddy), a hosted multi-tenant mode with HMAC-signed provisioning, and 38 tools. It uses an unofficial WhatsApp API: read the risks section before bulk sending.

Quick start: `cp .env.example .env`, fill the secrets, `docker compose --profile kokoro --profile whisper up -d`.

Don't want to self-host? The managed **Tudo pronto** plan (Brazil, R$ 49,90/month) gives you a ready connector URL for Claude or ChatGPT: [wpp.prismax.tech](https://wpp.prismax.tech/assinar).
