# Receitas

Pedidos prontos para colar no assistente. Escreva do seu jeito: o assistente escolhe as ferramentas. Entre parênteses, as ferramentas que ele costuma usar.

## Dia a dia

- **"O que eu perdi hoje? Resume as conversas não lidas e me diz quem está esperando resposta."** (`conversas_recentes`, `ler_conversa`)
- **"Lê a conversa com a Carla e me diz o que ela pediu no áudio."** (`ler_conversa` já transcreve)
- **"Abre o PDF que o Beto mandou e resume em três tópicos."** (`ler_conversa` mostra o código, `ver_midia` abre)
- **"Responde a Carla dizendo que o orçamento sai amanhã até meio-dia."** (`enviar_texto`, depois `confirmar_envio`)
- **"Manda isso como áudio, com a minha voz."** (`enviar_audio`)
- **"Agenda pra segunda às 9h uma mensagem pro grupo da obra lembrando da entrega."** (`enviar_texto` + `confirmar_envio` com `agendar_para`)
- **"O que tem agendado? Cancela o da segunda."** (`listar_agendados`, `cancelar_agendado`)

## Estilo e contexto

- **"Aprende como eu escrevo e me mostra o resumo."** (`aprender_meu_estilo`, `meu_estilo`)
- **"Anota que o Beto prefere áudio e só responde à noite."** (`anotar_contato`)
- **"Como está meu uso este mês?"** (`status`)

## Agenda

- **"Marca com o Beto quinta às 15h, uma hora, no escritório, e avisa ele."** (`criar_compromisso` com `avisar_contato`: o aviso vira rascunho para você aprovar)
- **"O que eu tenho essa semana?"** (`listar_agenda`)
- **"Passa a reunião de quinta para sexta no mesmo horário e avisa."** (`mover_compromisso`)
- **"Cancela o dentista e me dá o link da agenda pra eu colocar no Google Agenda."** (`cancelar_compromisso`, `listar_agenda` traz o link .ics)

Para assinar o link .ics: no Google Agenda, **Outras agendas > + > Do URL**; no Apple Calendário, **Arquivo > Nova assinatura de calendário**; no Outlook, **Adicionar calendário > Assinar da Web**. O link é privado: quem tiver o link vê os compromissos.

## Base de conhecimento e atendente

1. **"Meu negócio é uma ótica no centro. Atendo de segunda a sábado, das 9h às 19h. Exame de vista grátis na compra dos óculos."** (`definir_meu_perfil`)
2. **"Adiciona na base a página de perguntas frequentes do meu site: https://..."** (`base_adicionar` com `url`)
3. **"Adiciona esse PDF da tabela de preços."** (`base_adicionar` com `pdf_base64`)
4. **"Liga o atendente em modo rascunho."** (`configurar_atendente`)
5. Depois de uns dias revisando: **"Pode ligar o automático de segunda a sexta, das 9h às 18h."**
6. **"Pausa o atendente por duas horas."** (`pausar_atendente`)

O atendente precisa receber as mensagens: aponte o webhook da Evolution para `https://SEU_DOMINIO/webhook/whatsapp/<WEBHOOK_SECRET>` (no modo hospedado isso já vem configurado).

## Envio em massa, do jeito certo

**"Manda para a Ana, o Beto e a Carla: Oi {nome}, a turma de sábado confirmou! Responde SAIR se não quiser mais receber."** (`enviar_em_massa`, depois `confirmar_envio`)

- `{nome}` vira o primeiro nome de cada pessoa.
- O lote respeita os limites por hora e por dia. O que passar continua sozinho depois.
- Leia [boas-praticas.md](boas-praticas.md) antes de usar com listas grandes.

## Imagem e vídeo

- **"Gera uma imagem quadrada do combo de sábado, estilo foto de cardápio, e manda no grupo dos clientes."** (`gerar_imagem` com `enviar_para`: o envio vira rascunho)
- **"Faz um vídeo vertical de 5 segundos de uma xícara de café soltando fumaça."** (`gerar_video`. Se demorar, o assistente recebe um `job_id` e consulta depois)
- **"Quais modelos de imagem e vídeo posso usar?"** (`listar_modelos_midia`)

### Modelos sugeridos (OpenRouter)

Conferidos nas páginas do OpenRouter em dezembro de 2026. Preços mudam: confira antes de trocar o padrão.

| Uso | Modelo (id) | Observação |
|---|---|---|
| Atendente (padrão) | `google/gemini-3.6-flash` | Rápido, barato, 1M de contexto |
| Atendente (mais barato) | `google/gemini-3-flash-preview` | Alternativa |
| Imagem (padrão) | `bytedance-seed/seedream-4.5` | Cerca de US$ 0,04 por imagem |
| Imagem com texto | `openai/gpt-image-2` | Cobrado por token; aposentadoria anunciada para 10/02/2027 |
| Imagem fotorrealista | `black-forest-labs/flux.2-pro` | Citado na documentação; preço não conferido |
| Vídeo (padrão) | `bytedance/seedance-2.0` | A partir de cerca de US$ 0,07 a 0,15 por segundo |
| Vídeo com som | `google/veo-3.1` | Cerca de US$ 0,40 por segundo com áudio |
| Vídeo (outros) | `minimax/hailuo-3`, `alibaba/wan-2.7` | Citados na documentação; preço não conferido |

Troque o padrão no `.env` (`ATTENDANT_MODEL`, `IMAGE_MODEL`, `VIDEO_MODEL`) ou peça um modelo específico na hora ("gera com o Veo").

## Automação (n8n, Make, Zapier)

Use o mesmo endereço do conector no nó de cliente MCP. Para automações, o modo de confirmação continua valendo: o fluxo cria o rascunho e outro passo (ou você) chama `confirmar_envio`. Só use `CONFIRMATION_MODE=direct` num servidor separado e com `ALLOWED_RECIPIENTS` preenchido.
