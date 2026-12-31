# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Bun installs and runs the scripts; Node builds and serves Next.js. Under
# Bun 1.4.2, pages loaded at the same time got an undefined component
# (« Element type is invalid »): the build failed on "/", and the server could
# answer 500. Same Debian on both sides, so the binary is enough.
# ---------------------------------------------------------------------------
FROM node:24-trixie-slim AS node

# ---------------------------------------------------------------------------
# deps: dependencies only, so a source-only change does not reinstall them.
# ---------------------------------------------------------------------------
FROM oven/bun:1.4.2 AS deps

WORKDIR /app

COPY package.json bun.lock ./

RUN bun install --frozen-lockfile

# ---------------------------------------------------------------------------
# tools: source + dev dependencies, without building Next.js. Used by compose
# for one-shot jobs (drizzle migrations, admin:create).
# ---------------------------------------------------------------------------
FROM deps AS tools

WORKDIR /app

COPY . .

CMD ["bun", "run", "db:migrate"]

# ---------------------------------------------------------------------------
# builder: compiles the app.
#
# NEXT_PUBLIC_* values are inlined into the browser bundle by `next build`,
# so the realtime URL has to be known HERE, not at `docker run`. It arrives as
# a build arg from compose.yaml; changing it requires a rebuild.
# ---------------------------------------------------------------------------
FROM deps AS builder

WORKDIR /app

# Left empty on purpose. With no value baked in, the browser derives the
# game server's address from the page it was served from, so one image
# works behind localhost, a LAN address or a domain. Compose passes a
# value when a deployment needs to point somewhere else.
ARG NEXT_PUBLIC_REALTIME_URL=
ENV NEXT_PUBLIC_REALTIME_URL=${NEXT_PUBLIC_REALTIME_URL}

# TURN relay for WebRTC, same story: inlined into the bundle at build time.
# An ARG that is not redeclared HERE is silently dropped by Docker, so
# compose passing the value is not enough — without these two lines the
# bundle ships STUN-only and every peer behind a strict NAT fails to
# connect, whatever .env says.
ARG NEXT_PUBLIC_TURN_URL=
ENV NEXT_PUBLIC_TURN_URL=${NEXT_PUBLIC_TURN_URL}
ARG NEXT_PUBLIC_TURN_USERNAME=
ENV NEXT_PUBLIC_TURN_USERNAME=${NEXT_PUBLIC_TURN_USERNAME}
ARG NEXT_PUBLIC_TURN_CREDENTIAL=
ENV NEXT_PUBLIC_TURN_CREDENTIAL=${NEXT_PUBLIC_TURN_CREDENTIAL}

# LiveKit endpoint the BROWSER dials; inlined at build time, same reason
# as the TURN args above.
ARG NEXT_PUBLIC_LIVEKIT_URL=
ENV NEXT_PUBLIC_LIVEKIT_URL=${NEXT_PUBLIC_LIVEKIT_URL}

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

COPY --from=node /usr/local/bin/node /usr/local/bin/node

COPY . .

RUN bun run build


# ---------------------------------------------------------------------------
# backup: the program which copies the database (see backup/). Same Postgres
# as the server, so that pg_dump and pg_restore always match it.
# ---------------------------------------------------------------------------
FROM oven/bun:1.4.2-alpine AS bun-alpine

FROM postgres:16-alpine AS backup

RUN apk add --no-cache age libgcc libstdc++ openssh-client-default openssh-keygen openssh-keyscan rclone

COPY --from=bun-alpine /usr/local/bin/bun /usr/local/bin/bun

WORKDIR /app

COPY drizzle ./drizzle
COPY backup ./backup

RUN install -d -o postgres -g postgres -m 700 /data
USER postgres
VOLUME /data
EXPOSE 8090
ENTRYPOINT []
CMD ["bun", "backup/main.ts"]

# ---------------------------------------------------------------------------
# runner: ships only the standalone server, its traced dependencies and the
# static assets. No install step, no source, no dev tooling.
# ---------------------------------------------------------------------------
FROM oven/bun:1.4.2 AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

COPY --from=node /usr/local/bin/node /usr/local/bin/node

COPY --from=builder --chown=bun:bun /app/public ./public
COPY --from=builder --chown=bun:bun /app/.next/standalone ./
COPY --from=builder --chown=bun:bun /app/.next/static ./.next/static

USER bun

EXPOSE 3000

# `server.js` is the entrypoint emitted by `output: "standalone"`.
CMD ["node", "server.js"]
