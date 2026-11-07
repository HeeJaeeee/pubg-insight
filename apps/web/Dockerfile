FROM node:24.14.0-bookworm-slim AS build

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
ARG NEXT_PUBLIC_PUBG_ACQUISITION_TURNSTILE_SITE_KEY
ENV NEXT_PUBLIC_PUBG_ACQUISITION_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_PUBG_ACQUISITION_TURNSTILE_SITE_KEY
ARG NEXT_PUBLIC_KAKAO_ENABLED=false
ENV NEXT_PUBLIC_KAKAO_ENABLED=$NEXT_PUBLIC_KAKAO_ENABLED
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.18.0 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile

COPY contracts contracts
COPY apps/web apps/web
RUN pnpm --filter @pubg-insight/web build

FROM node:24.14.0-bookworm-slim AS runtime

ARG VCS_REF
LABEL org.opencontainers.image.revision=$VCS_REF

ENV NODE_ENV=production
# The server died with "JavaScript heap out of memory" at the ~770 MB default limit (2026-11-07 07:17 KST, restart count 1);
# the 1536m container leaves room for native image/OG memory. A stopgap: the heap growth itself is still to be diagnosed.
ENV NODE_OPTIONS=--max-old-space-size=1024
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
WORKDIR /app

RUN apt-get update \
    && apt-get upgrade -y \
    && rm -rf /var/lib/apt/lists/* \
        /usr/local/lib/node_modules/npm \
        /usr/local/lib/node_modules/corepack \
        /opt/yarn-v1.22.22 \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
        /usr/local/bin/yarn /usr/local/bin/yarnpkg

COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public

USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
