FROM docker.io/library/node:24-bookworm-slim AS builder

ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /src

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run plugins:setup \
	&& NODE_OPTIONS=--max-old-space-size=4096 npm run build \
	&& node scripts/build-server.mjs

FROM docker.io/library/node:24-bookworm-slim AS runner

RUN apt-get update && apt-get install -y --no-install-recommends \
		ca-certificates \
		chromium \
		fonts-dejavu-core \
		fonts-liberation \
	&& rm -rf /var/lib/apt/lists/*

RUN mkdir -p /app /var/lib/learnharness/data /var/lib/learnharness/auth \
	&& chown -R node:node /app /var/lib/learnharness \
	&& chmod 755 /var/lib/learnharness/data \
	&& chmod 700 /var/lib/learnharness/auth

WORKDIR /app
COPY --from=builder --chown=node:node /src/.next/standalone ./

USER node

ENV NODE_ENV=production \
	NEXT_TELEMETRY_DISABLED=1 \
	HOSTNAME=0.0.0.0 \
	PORT=3000 \
	LH_DATA_DIR=/var/lib/learnharness/data \
	LH_AUTH_FILE=/var/lib/learnharness/auth/auth.json \
	CHROME_PATH=/usr/bin/chromium \
	PI_OAUTH_CALLBACK_HOST=0.0.0.0

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
	CMD node -e "fetch('http://127.0.0.1:3000/api/settings').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
