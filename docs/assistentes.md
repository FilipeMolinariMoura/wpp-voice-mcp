# Assistentes compatíveis

Onde o cliente do plano Tudo pronto cola o link do conector. Esta é a fonte da parede de
assistentes da landing (`landing/index.html`, seção "Funciona com o assistente que você já usa").

Regra: só entra na landing o assistente cuja documentação oficial mostra como adicionar um
servidor MCP remoto (uma URL) ou um conector personalizado. Marca aparece como "funciona com",
nunca como parceria ou endosso. Conferido em 12/12/2026. Planos, países e caminhos de menu mudam:
confira o link oficial antes de mandar o passo a passo para um cliente.

## Assistentes de conversa (os do dia a dia, inclusive no celular)

### Claude

- Planos: todos. No gratuito, 1 conector personalizado. Pro e Max sem esse limite. Em Team e
  Enterprise, quem adiciona é o dono da organização.
- Onde: no site ou no app de computador, **Personalizar > Conectores > Adicionar conector
  personalizado**, cole o link e confirme. Em Team e Enterprise: **Configurações da organização >
  Conectores**.
- Celular: depois de adicionado, o conector funciona no app do celular, inclusive por voz.
- Documentação oficial:
  - https://support.claude.com/en/articles/11175166
  - https://claude.com/docs/connectors/custom/add-unlisted

### ChatGPT

- Planos: a documentação oficial fala em **Business e Enterprise/Edu, no site** (chatgpt.com).
  Plus e Pro não aparecem como suportados para conector MCP personalizado.
- Onde: **chatgpt.com/plugins > + > Adicionar servidor MCP personalizado**, cole o link, escolha a
  autenticação e crie como plugin. Em workspace, pode precisar de permissão do administrador.
- Documentação oficial:
  - https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt
  - https://developers.openai.com/apps-sdk/deploy/connect-chatgpt
- Atenção para os anúncios: quem tem ChatGPT gratuito, Plus ou Pro pode não conseguir colar o
  conector hoje. A landing diz isso nas dúvidas. Vale confirmar antes de usar só "ChatGPT" no
  criativo, ou trocar por "ChatGPT ou Claude" (o Claude aceita até no plano gratuito).

### Gemini

- Planos: conta pessoal do Google, maior de 18 anos, **só nos Estados Unidos e em inglês** por
  enquanto, com o histórico de atividade ligado.
- Onde: gemini.google.com > **Configurações > Apps conectados > Apps personalizados > Adicionar
  app personalizado**, cole o link.
- Celular: depois de adicionado, vale no site e no app.
- Documentação oficial: https://support.google.com/gemini/answer/17209137

### Grok

- Planos: todos os usuários, segundo a documentação.
- Onde: **grok.com/connectors > Novo conector > Personalizado**, cole o link e a autenticação.
- Documentação oficial: https://docs.grok.com/grok/connectors

### Grok Bot

- É o "Grokbot" que o Filipe citou: o agente pessoal da SpaceXAI. Em beta, para assinantes
  SuperGrok e Cursor Pro+.
- Onde: no próprio chat, peça "Add this MCP server: <link>" e informe a chave ou o cabeçalho de
  autenticação.
- Documentação oficial:
  - https://grok.com/news/introducing-grok-bot
  - Resposta da equipe no fórum oficial: https://forum.cursor.com/t/grok-bot-remote-mcp-support/177375
    (também https://forum.cursor.com/t/grokbot-custom-connectors/169965/5)

### Le Chat (Mistral)

- Planos: quem é administrador da conta (no Free, Pro e Student, o dono já é administrador).
- Onde: **Inteligência > Conectores > + Adicionar conector > aba Conector MCP personalizado**,
  nome e link, **Conectar**. Aceita sem autenticação, Bearer/Basic ou OAuth 2.1.
- Documentação oficial: https://help.mistral.ai/en/articles/393572-configuring-a-custom-connector

### Perplexity

- Planos: Pro e Enterprise (a página oficial não lista os planos; informação de documentação de
  terceiros, conferir).
- Onde, no site: **Plugins** (ou **Personalizar > Conectores**) **> Adicionar personalizado >
  Conector > Adicionar conector MCP > Remoto**, nome e link (HTTPS), autenticação (OAuth, chave de API
  ou nenhuma), transporte, aceitar e **Adicionar**.
- Documentação oficial: https://www.perplexity.ai/help-center/en/articles/13915507-adding-custom-remote-connectors

### Manus

- Onde: **Configurações > Integrações > Servidores MCP personalizados > Adicionar servidor**, nome,
  link e credenciais, depois testar.
- Documentação oficial: https://www.manus.im/docs/integrations/custom-mcp

## Para empresas e para quem programa

| Assistente | Onde | Documentação oficial |
|---|---|---|
| Microsoft Copilot Studio (agentes de empresa) | Ferramentas > Adicionar ferramenta > Nova ferramenta > Model Context Protocol (só streamable) | https://learn.microsoft.com/microsoft-copilot-studio/mcp-add-existing-server-to-agent |
| Cursor | Configurações de MCP, servidor remoto por URL | https://cursor.com/docs/context/mcp |
| GitHub Copilot no VS Code | `mcp.json` ou comando "MCP: Add Server", tipo HTTP | https://code.visualstudio.com/docs/copilot/customization/mcp-servers e https://docs.github.com/en/copilot/how-tos/provide-context/use-mcp-in-your-ide/extend-copilot-chat-with-mcp |
| Windsurf | Cascade > MCP, servidor remoto por URL | https://docs.windsurf.com/windsurf/cascade/mcp |
| LM Studio | `mcp.json`, servidor remoto por URL | https://lmstudio.ai/docs/app/mcp |

## Automação (mesmo link, pelo cliente MCP de cada plataforma)

| Plataforma | Como | Documentação oficial |
|---|---|---|
| n8n | Nó MCP Client Tool | https://docs.n8n.io/integrations/builtin/cluster-nodes/sub-nodes/n8n-nodes-langchain.toolmcp/ |
| Make | App MCP Client | https://apps.make.com/mcp-client |
| Zapier | MCP Client by Zapier | https://help.zapier.com/hc/en-us/articles/38777069364109 |

## Fora da landing por enquanto (identificados, sem documentação oficial de conector por URL)

- **Muse (Meta Muse)**: agente pessoal da Meta. Não achamos documentação oficial do app para
  adicionar um servidor MCP personalizado. Só o Muse Code (terminal) documenta MCP:
  https://dev.meta.ai/docs/muse-code/extending. Entra na landing quando houver página oficial.
- **Dot**: provavelmente o "dots" da OpenAI, agente no ChatGPT Plus e acima. Sem confirmação oficial
  de que aceita apps MCP personalizados.
- **Meta AI (app)**: não aceita conector MCP personalizado.
- **Microsoft Copilot (app de consumidor)**: não aceita. Só o Copilot Studio, de empresas, aceita.

## Não identificado

- **"Do It"**: nenhum assistente com esse nome foi encontrado. Pode ser o "dots" (acima) ou outro
  produto. Precisa de confirmação do Filipe (nome exato ou link).

## Como atualizar

1. Achou um assistente novo? Só inclua com um link oficial que mostre onde colar a URL do conector.
2. Ícone: use o do Simple Icons (CC0) se existir, salvo em `landing/assets/icons/` com a cor oficial.
   Se não existir, entra só o nome com o ícone genérico da landing.
3. Atualize a parede em `landing/index.html`, a lista da dúvida "Em quais assistentes eu consigo
   conectar?" e esta página.
