# Site e checkout do whatsapp-voice-mcp para hospedagem própria (atrás de um proxy com TLS).
# Sem dependências: só o Node e os arquivos do site. O pacote baixar/whatsapp-voice-mcp.tar.gz é
# gerado por scripts/publicar-vps.sh (git archive) antes do build.
FROM node:22-alpine
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --chown=node:node . .
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "servidor.mjs"]
