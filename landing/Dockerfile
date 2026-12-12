# Site e checkout do whatsapp-voice-mcp para hospedagem própria (atrás de um proxy com TLS).
# Estágio 1 compila a home (React/Vite em app/). Estágio 2 só tem Node e arquivos estáticos.
FROM node:22-alpine AS app
WORKDIR /src/app
COPY app/package.json app/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY app/ ./
# O checkout usa a mesma validação do servidor (../js/validacao.js).
COPY js/validacao.js /src/js/validacao.js
RUN npm run build

FROM node:22-alpine
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --chown=node:node . .
RUN rm -rf app && mkdir -p app /data && chown node:node /data
COPY --from=app --chown=node:node /src/app/dist ./app/dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "servidor.mjs"]
