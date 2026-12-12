#!/usr/bin/env bash
# Instalador do whatsapp-voice-mcp (auto-hospedado, grátis, código aberto).
#
#   curl -fsSL https://wpp.prismax.tech/instalar.sh | bash
#
# O que ele faz, nesta ordem:
#   1. confere se o Docker está instalado e rodando;
#   2. baixa o código para ~/whatsapp-voice-mcp (ou WVM_DIR);
#   3. cria o .env com senhas aleatórias e pergunta seu nome e telefone (só na primeira vez);
#   4. sobe o servidor MCP, a Evolution API (WhatsApp), Postgres e Redis com docker compose;
#   5. mostra o endereço e o token para colar no seu assistente.
#
# Rodar de novo atualiza o código e mantém o seu .env e os seus dados.
set -euo pipefail

BASE="${WVM_BASE:-https://wpp.prismax.tech}"
DIR="${WVM_DIR:-$HOME/whatsapp-voice-mcp}"
PACOTE="$BASE/baixar/whatsapp-voice-mcp.tar.gz"

negrito() { printf '\033[1m%s\033[0m\n' "$*"; }
passo() { printf '\n\033[1;38;5;209m▸ %s\033[0m\n' "$*"; }
erro() { printf '\033[31m✖ %s\033[0m\n' "$*" >&2; exit 1; }

# Lê do terminal mesmo quando o script chega por "curl | bash".
perguntar() {
  local texto="$1" padrao="${2:-}" resposta=""
  if [ -r /dev/tty ]; then
    printf '%s' "$texto" > /dev/tty
    IFS= read -r resposta < /dev/tty || true
  fi
  printf '%s' "${resposta:-$padrao}"
}

aleatorio() {
  if command -v openssl > /dev/null 2>&1; then openssl rand -hex "$1"
  else LC_ALL=C tr -dc 'a-f0-9' < /dev/urandom | head -c "$(($1 * 2))"; fi
}

# Troca (ou acrescenta) CHAVE=valor no .env sem depender de sed -i (que muda entre Mac e Linux).
definir() {
  local chave="$1" valor="$2" arq="$DIR/.env" tmp
  tmp="$(mktemp)"
  awk -v k="$chave" -v v="$valor" '
    BEGIN { feito = 0 }
    $0 ~ "^" k "=" { print k "=" v; feito = 1; next }
    { print }
    END { if (!feito) print k "=" v }
  ' "$arq" > "$tmp"
  cat "$tmp" > "$arq"
  rm -f "$tmp"
}

negrito "whatsapp-voice-mcp · instalação"

passo "Conferindo o Docker"
if ! command -v docker > /dev/null 2>&1; then
  echo "O Docker não está instalado. Instale e rode este comando de novo:"
  echo "  Mac e Windows: https://www.docker.com/products/docker-desktop/"
  echo "  Linux:         curl -fsSL https://get.docker.com | sh"
  exit 1
fi
docker info > /dev/null 2>&1 || erro "O Docker está instalado, mas não está rodando. Abra o Docker Desktop (ou 'sudo systemctl start docker') e tente de novo."
docker compose version > /dev/null 2>&1 || erro "Falta o Docker Compose v2 ('docker compose'). Atualize o Docker."
command -v curl > /dev/null 2>&1 || erro "Falta o curl."
command -v tar > /dev/null 2>&1 || erro "Falta o tar."
echo "ok"

passo "Baixando o código para $DIR"
mkdir -p "$DIR"
curl -fsSL "$PACOTE" | tar -xz -C "$DIR" --strip-components=1
echo "ok"

cd "$DIR"
if [ ! -f .env ]; then
  passo "Criando o .env"
  cp .env.example .env
  chmod 600 .env
  definir EVOLUTION_API_KEY "$(aleatorio 24)"
  definir POSTGRES_PASSWORD "$(aleatorio 16)"
  definir MCP_AUTH_TOKEN "$(aleatorio 32)"
  definir WEBHOOK_SECRET "$(aleatorio 16)"

  nome="$(perguntar 'Seu nome (como vai assinar as mensagens): ' '')"
  [ -n "$nome" ] && definir OWNER_NAME "$nome"
  while :; do
    tel="$(perguntar 'Seu WhatsApp com DDI e DDD, só números (ex.: 5511999999999): ' '')"
    tel="$(printf '%s' "$tel" | tr -cd '0-9')"
    if [ -z "$tel" ] || { [ "${#tel}" -ge 12 ] && [ "${#tel}" -le 13 ]; }; then break; fi
    echo "Número inválido. Use 55 + DDD + número, por exemplo 5511999999999."
  done
  [ -n "$tel" ] && definir OWNER_PHONE "$tel"

  echo
  echo "Voz e transcrição de áudio:"
  echo "  1) Grátis e local (Kokoro e Whisper). Baixa alguns GB na primeira vez."
  echo "  2) Sem voz por enquanto (dá para ligar depois no .env)."
  voz="$(perguntar 'Escolha [1/2] (padrão 1): ' '1')"
  if [ "$voz" = "2" ]; then
    definir TTS_PROVIDER none
    definir STT_PROVIDER none
  else
    definir TTS_PROVIDER openai
    definir STT_PROVIDER openai
    definir COMPOSE_PROFILES kokoro,whisper
  fi
else
  passo "Mantendo o .env que já existe"
fi

passo "Subindo os serviços (a primeira vez demora alguns minutos)"
docker compose up -d --build

passo "Esperando o servidor responder"
for _ in $(seq 1 60); do
  if curl -fsS http://127.0.0.1:8787/healthz > /dev/null 2>&1; then ok=1; break; fi
  sleep 3
done
[ "${ok:-}" = 1 ] || erro "O servidor não respondeu. Veja os logs com: cd $DIR && docker compose logs mcp"

token="$(grep '^MCP_AUTH_TOKEN=' .env | cut -d= -f2-)"
echo
negrito "Pronto. O servidor está rodando no seu computador."
echo
echo "Endereço do conector:  http://127.0.0.1:8787/mcp"
echo "Token (trate como senha): $token"
echo
echo "Claude Code:"
echo "  claude mcp add --transport http whatsapp http://127.0.0.1:8787/mcp --header \"Authorization: Bearer $token\""
echo
echo "Cursor (~/.cursor/mcp.json):"
echo "  { \"mcpServers\": { \"whatsapp\": { \"url\": \"http://127.0.0.1:8787/mcp\", \"headers\": { \"Authorization\": \"Bearer $token\" } } } }"
echo
echo "Depois, peça ao assistente: \"conecta meu WhatsApp, apelido pessoal\" e leia o QR Code no celular"
echo "(WhatsApp > Aparelhos conectados > Conectar um aparelho)."
echo
echo "Comandos úteis (dentro de $DIR):"
echo "  docker compose logs -f mcp     ver o que está acontecendo"
echo "  docker compose down            desligar"
echo "  docker compose up -d           ligar de novo"
echo
echo "Assistentes no navegador ou no celular (Claude.ai, ChatGPT) precisam de um endereço https público."
echo "Para isso, veja https://wpp.prismax.tech/instalar#publico ou assine o plano Tudo pronto."
