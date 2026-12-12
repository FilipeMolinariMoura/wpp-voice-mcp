# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/), versões em [SemVer](https://semver.org/lang/pt-BR/).

## [Não lançado]

## [1.0.0] - 2026-12-12

### Adicionado

- Servidor MCP com transporte stdio e HTTP sem sessão, `/healthz`, `/metrics`, limite de corpo, CORS opcional e desligamento gracioso.
- 38 ferramentas em português: leitura de conversas com transcrição de áudio, fotos, PDFs e vídeos; envio de texto, áudio, arquivo e em massa com rascunho, confirmação e agendamento; estilo de escrita; anotações por contato; vozes e clonagem com consentimento; agenda com lembretes e feed .ics; base de conhecimento com busca local; atendente com modo rascunho e automático; geração de imagem e vídeo pelo OpenRouter; consumo do mês.
- Provedores: Evolution API (padrão) e uazapi; ElevenLabs, Fish Audio e servidores compatíveis com OpenAI (Kokoro, Whisper); OpenRouter.
- Limites de envio por hora e por dia, intervalo com variação e "digitando...". Lotes que passam do limite continuam sozinhos.
- Modo hospedado multi-cliente: tokens por cliente guardados como hash, provisionamento assinado vindo da landing, estados do cliente, mensagens prontas e painel do operador (`npm run admin`).
- Docker multi-stage com ffmpeg e poppler-utils, docker-compose com Evolution API, Postgres, Redis e perfis `kokoro`, `whisper` e `caddy`.
- CI no GitHub Actions (Node 20 e 22, checagens, build e imagem Docker).
