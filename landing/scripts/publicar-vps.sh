#!/usr/bin/env bash
# Publica o site na VPS do Prisma (atalho ssh "prismax"), em /opt/wpp-voice-mcp/site.
#
#   ./landing/scripts/publicar-vps.sh
#
# 1. Gera baixar/whatsapp-voice-mcp.tar.gz com o código do último commit (git archive: só o que
#    está versionado, então os documentos internos ignorados nunca entram).
# 2. Envia os arquivos do site e o compose.
# 3. Constrói e sobe o contêiner na VPS. Os segredos ficam em /opt/wpp-voice-mcp/site/site.env,
#    que já precisa existir lá (modelo em landing/.env.example).
set -euo pipefail

HOST="${WVM_VPS:-prismax}"
DESTINO="/opt/wpp-voice-mcp/site"
RAIZ_REPO="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
SITE="$RAIZ_REPO/landing"

if [ -n "$(git -C "$RAIZ_REPO" status --porcelain -- landing)" ]; then
  echo "Há mudanças sem commit em landing/. Faça commit antes de publicar." >&2
  exit 1
fi

mkdir -p "$SITE/baixar"
git -C "$RAIZ_REPO" archive --format=tar.gz --prefix=whatsapp-voice-mcp/ \
  -o "$SITE/baixar/whatsapp-voice-mcp.tar.gz" HEAD -- . ':(exclude)landing' ':(exclude)assets/video'
echo "pacote: $(du -h "$SITE/baixar/whatsapp-voice-mcp.tar.gz" | cut -f1)"

ssh "$HOST" "mkdir -p $DESTINO && test -f $DESTINO/site.env" || {
  echo "Falta $DESTINO/site.env na VPS. Crie a partir de landing/.env.example." >&2
  exit 1
}

rsync -az --delete \
  --exclude '.env' --exclude '.env.*' --exclude 'site.env' --exclude 'node_modules' \
  --exclude 'tests' --exclude 'deploy' --exclude '.vercel' --exclude 'docker-compose.yml' \
  "$SITE/" "$HOST:$DESTINO/"
rsync -az "$SITE/deploy/docker-compose.yml" "$HOST:$DESTINO/docker-compose.yml"

ssh "$HOST" "cd $DESTINO && docker compose up -d --build && for i in \$(seq 1 20); do
  s=\$(docker inspect -f '{{.State.Health.Status}}' wpp-site-1 2>/dev/null || true)
  [ \"\$s\" = healthy ] && echo 'site saudável' && exit 0; sleep 3; done; echo 'site não ficou saudável' >&2; docker logs --tail 30 wpp-site-1; exit 1"
