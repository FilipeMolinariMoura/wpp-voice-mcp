# Guia de marca · WhatsApp Voice MCP

![Paleta](../assets/palette.png)

## 1. Propósito

**Manifesto**

Você não abriu seu negócio para passar o dia respondendo "oi, tudo bem?".
Mas o cliente espera resposta. E espera ouvir você, não um robô.

O WhatsApp Voice MCP é um assistente que mora no seu próprio WhatsApp.
Ele lê as conversas, resume o que importa, aprende o seu jeito de escrever e grava áudios com a sua voz.
Você só olha, ajusta se quiser e aprova.

Sai do operacional. Fica no estratégico.
E nada sai em seu nome sem você dizer "pode mandar".

## 2. Posicionamento

**Para quem:** profissionais ocupados, freelancers, donos de pequenos negócios e criadores que vivem no WhatsApp, precisam responder cliente e não dão conta. Gente que prefere mandar um áudio a digitar.

**O que é:** um servidor MCP open source que transforma qualquer cliente MCP (Claude Desktop, Claude Code, Cursor, n8n e outros) num assistente pessoal dentro do seu número de WhatsApp.

**Por que é diferente:**

1. **É o seu número, não um bot.** As mensagens saem de você, para os seus contatos, no seu histórico.
2. **Fala com a sua voz.** Áudio com voz clonada (ElevenLabs) ou com vozes gratuitas (Kokoro rodando na sua máquina, Fish Audio). Dá para começar sem gastar nada.
3. **Escreve do seu jeito.** Analisa as mensagens que você mandou (tamanho, emojis, saudações, "vc", "kkkk", despedidas) e monta um perfil de estilo para os rascunhos soarem como você.
4. **Você sempre aprova.** Todo envio vira rascunho primeiro. Limite de 30 envios por hora. Isso é recurso de confiança, não limitação.

**Frase de posicionamento:**
Para quem vive no WhatsApp e não tem tempo de responder todo mundo, o WhatsApp Voice MCP é o assistente que escreve e fala do seu jeito, com a sua voz, e só envia quando você aprova.

**Honestidade como parte da marca:** o projeto usa uma API não oficial do WhatsApp (uazapi). Existe risco de bloqueio do número, principalmente com volume alto ou mensagens para quem não te conhece. A gente fala isso de frente, no README e nos vídeos quando couber. Marca que esconde risco perde confiança no primeiro problema.

## 3. Taglines

**Principal:**
> **Seu WhatsApp, do seu jeito, com a sua voz.**

Alternativas (para vídeo, post e variações de banner):

- Sai do operacional. Fica no estratégico.
- Um assistente no seu WhatsApp que fala igual a você.
- Responde por você. Só envia quando você aprova.
- Seu cliente ouve você. Mesmo quando você não tem tempo.
- Menos digitar, mais decidir.
- O áudio é seu. O tempo também.

**Descrição curta (GitHub "About", até 160 caracteres):**
> Servidor MCP que transforma seu WhatsApp num assistente pessoal: resume conversas, escreve do seu jeito e manda áudio com a sua voz. Você aprova tudo.

## 4. Tom de voz

Falamos como um amigo que manja de tecnologia explicando no bar, não como um manual.

| Somos | Não somos |
|---|---|
| Diretos, frases curtas | Corporativos, cheios de jargão |
| Brasileiros, informais e educados | Gringos traduzidos ("alavancar sinergias") |
| Concretos: "resume 80 mensagens do grupo do cliente" | Vagos: "revoluciona sua comunicação" |
| Honestos sobre limites e riscos | Promessa de mágica ("100% automático", "nunca mais responda ninguém") |
| Confiantes, com um pouco de humor | Arrogantes ou alarmistas |

**Regras práticas**

- Segunda pessoa: "você", "seu WhatsApp".
- Um benefício por frase. Se precisa de vírgula demais, quebra.
- Verbos de ação: lê, resume, escreve, grava, aprova, agenda.
- Nunca prometer o que o projeto não faz. Ele não responde sozinho sem aprovação, não "substitui você 24h", não é oficial do WhatsApp.
- Termos técnicos (MCP, TTS, API) aparecem com uma explicação de meia linha na primeira vez.
- Sem travessão longo nos textos. Use ponto, vírgula ou dois-pontos.
- A autoria é do Filipe Molinari. Compatibilidade com clientes MCP (Claude, Cursor, n8n) aparece só como nota técnica.

## 5. Paleta

Fundo escuro, um destaque quente e forte, um secundário frio e suave. Funciona em tela de celular no escuro e se destaca no feed. Propositalmente longe do verde do WhatsApp para não parecer produto oficial.

| Nome | Hex | Uso |
|---|---|---|
| **Noite** | `#0E0D14` | Fundo principal, texto sobre Brasa |
| **Superfície** | `#1A1823` | Cartões, caixas de título, blocos de código |
| **Linha** | `#2C2938` | Bordas, divisórias, chips |
| **Brasa** | `#FF5A1F` | Destaque: símbolo, palavra-chave, botão principal |
| **Brasa clara** | `#FF8A5C` | Texto pequeno em destaque sobre fundo escuro |
| **Lavanda** | `#B7A4FF` | Secundária: selo "mcp", estados de rascunho, detalhes |
| **Papel** | `#F5F1EA` | Texto principal sobre fundo escuro |
| **Névoa** | `#9A95A8` | Texto de apoio, legendas, metadados |

**Contraste sobre Noite:** Papel 17,2:1 · Lavanda 9,0:1 · Brasa 6,2:1 · Névoa 6,7:1. Todos passam AA para texto normal.
**Atenção:** Brasa e Lavanda não servem como cor de texto sobre fundo branco (3,1:1 e 2,2:1). No fundo claro, texto em Noite e Brasa só em elementos grandes.

**Proporção sugerida:** 70% Noite/Superfície, 20% Papel, 8% Brasa, 2% Lavanda. Se a Brasa aparece em tudo, ela para de destacar.

## 6. Tipografia

Todas gratuitas, do Google Fonts, licença OFL.

| Papel | Fonte | Pesos | Onde |
|---|---|---|---|
| Display e títulos | **Space Grotesk** | 700, 500 | Logotipo, títulos, legendas de vídeo |
| Texto corrido | **Space Grotesk** | 400 | Subtítulos e textos curtos em peças |
| Técnica | **JetBrains Mono** | 400, 600, 700 | Selo "mcp", chips, comandos, metadados |
| Manuscrita (só vídeo) | **Caveat** | 400 | "link na bio" e legendas do estilo intimista |

**Regras**

- Títulos com espaçamento entre letras levemente negativo (cerca de -2% a -3%).
- Legenda de vídeo: Space Grotesk 700, CAIXA ALTA.
- Mono só para coisas que "são código": nomes de ferramentas, comandos, rótulos curtos. Nunca para parágrafos.
- Caveat sempre em minúsculas e nunca em peças estáticas do GitHub.

## 7. Logo

**Conceito:** um balão de conversa com quina viva no canto inferior esquerdo (a "ponta" da fala), preenchido com uma onda sonora de cinco barras desiguais, como um áudio de verdade. Mensagem e voz no mesmo símbolo.

**Arquivos (pasta `assets/`)**

| Arquivo | Uso |
|---|---|
| `logo.svg` | Símbolo sozinho, fundo transparente |
| `logo-tile.svg` / `.png` | Ícone quadrado escuro: avatar do GitHub, TikTok, LinkedIn, favicon |
| `logo-wordmark.svg` / `.png` | Símbolo + nome, para fundo escuro |
| `logo-wordmark-light.svg` / `.png` | Símbolo + nome, para fundo claro |
| `banner.svg` / `.png` | Topo do README (1280x400) |
| `social-preview.svg` / `.png` | Prévia social do GitHub (1280x640). Subir o PNG em Settings > General > Social preview |
| `palette.svg` / `.png` | Folha de cores |
| `video/end-card.*` | Cartela final "link na bio" (1080x1920) |
| `video/title-card.*` | Título + lower third, PNG transparente para sobrepor no editor |
| `video/title-card-preview.png` | Prévia do modelo aplicado sobre um fundo |

Os textos dos SVGs estão convertidos em curvas, então aparecem iguais em qualquer navegador, sem depender de fonte instalada.

**README com tema claro e escuro:**

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-wordmark.svg">
  <img alt="whatsapp-voice-mcp" src="assets/logo-wordmark-light.svg" width="420">
</picture>
```

**Faça**

- Mantenha uma área livre em volta do símbolo igual à largura de duas barras da onda.
- Use o símbolo em Brasa com barras em Noite, ou tudo em branco/preto quando precisar de uma cor só (como na cartela final).
- Tamanho mínimo: 24 px de altura no digital. Abaixo disso, use só o `logo-tile`.

**Não faça**

- Não pinte o símbolo de verde nem coloque o ícone de telefone do WhatsApp dentro dele.
- Não gire, não distorça, não troque a ordem das barras.
- Não aplique sombra, brilho, gradiente ou contorno.
- Não ponha o símbolo em cima de foto com muito detalhe sem uma caixa Noite por trás.
- Não troque a fonte do nome nem escreva "WhatsApp" com o logo oficial ao lado. O projeto não é afiliado ao WhatsApp nem à Meta, e isso precisa ficar claro.

## 8. Como mostrar o produto em vídeo

1. **Prova antes de explicação.** Os primeiros segundos mostram o resultado: o áudio chegando com a sua voz, o resumo de 80 mensagens em 5 linhas.
2. **A aprovação é o clímax, não o rodapé.** Mostre o rascunho na tela, você lendo, ajustando uma palavra e aprovando. É o momento em que a pessoa entende que pode confiar.
3. **Tela real, dados de mentira.** Grave com contatos de teste ou borre nomes e números. Nunca mostre conversa real de cliente.
4. **Celular na mão + tela do computador.** O pedido acontece no computador (cliente MCP); a mensagem chega no celular. Corte seco entre os dois.
5. **Som da voz clonada sempre audível.** É o efeito "uau". Deixe tocar pelo menos 3 segundos sem música por cima.
6. **Honestidade visível.** Em pelo menos um vídeo por semana, uma frase sobre o risco da API não oficial e o limite de envios. Isso gera comentário bom e afasta quem quer fazer spam.
7. **Identidade fixa:** legenda em Space Grotesk 700 caixa alta, branca com contorno preto fino; títulos com a caixa Noite e a palavra-chave em Brasa; final em tela preta com "link na bio" em Caveat.

**Área segura no 1080x1920:** deixe texto importante entre y = 250 e y = 1500 e longe dos 160 px da direita (botões do TikTok e Reels). Os modelos em `assets/video/` já respeitam isso.

## 9. Bio e descrições prontas

**TikTok / Instagram (até 80 caracteres):**
> Meu WhatsApp fala com a minha voz. Projeto open source 👇

**LinkedIn (título do projeto):**
> WhatsApp Voice MCP · assistente pessoal open source para WhatsApp, com voz própria e aprovação humana

**Hashtags base:** #whatsapp #automacao #produtividade #ia #opensource #mcp #devbrasil #empreendedorismo
