FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY scripts/copy-vendor.mjs scripts/
COPY features/puff/kokoro-engine.json features/puff/
RUN npm ci --no-fund --no-audit

FROM deps AS build
ENV NEXT_TELEMETRY_DISABLED=1 DOCKER=1
COPY . .
RUN npm run build

FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 NEXT_TELEMETRY_DISABLED=1 DOCKER=1
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:3000/api/health').then(res=>process.exit(res.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","server.js"]
