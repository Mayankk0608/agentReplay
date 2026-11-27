FROM node:24.22.3-bookworm-slim AS build

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ARG AGENTREPLAY_SITE_URL

RUN --mount=type=bind,target=/source \
    --mount=type=secret,id=build_ca \
    if [ -f /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi \
    && cp -r /source/app /source/next.config.ts /source/tsconfig.json \
      /source/package.json /source/package-lock.json /app/ \
    && npm ci --no-audit --no-fund --cache /tmp/npm-cache \
    && AGENTREPLAY_SITE_URL="${AGENTREPLAY_SITE_URL:-http://localhost:3000}" npm run build \
    && cp -r .next/static .next/standalone/.next/static \
    && rm -rf node_modules .next/cache /tmp/npm-cache

FROM node:24.22.3-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
RUN --mount=type=bind,from=build,source=/app/.next/standalone,target=/standalone \
    cp -r /standalone/. /app/ \
    && chown -R node:node /app \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

USER node
EXPOSE 3000
CMD ["node", "server.js"]
