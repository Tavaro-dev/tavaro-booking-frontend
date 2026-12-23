# syntax=docker/dockerfile:1.7
# Three images from one file: `customer`, `organizer` and `scanner`. The database and payments live on booking-backend.
ARG NODE_IMAGE=node:24-bookworm-slim

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/customer/package.json apps/customer/
COPY apps/organizer/package.json apps/organizer/
COPY apps/scanner/package.json apps/scanner/
COPY packages/core/package.json packages/core/
COPY packages/ui/package.json packages/ui/
RUN npm ci

FROM deps AS build
ARG NEXT_PUBLIC_SITE_URL=https://tavaro.in
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN npm run build

FROM ${NODE_IMAGE} AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
USER node
EXPOSE 3000

FROM web AS customer
COPY --from=build --chown=node:node /app/apps/customer/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/customer/.next/static ./apps/customer/.next/static
CMD ["node", "apps/customer/server.js"]

FROM web AS organizer
COPY --from=build --chown=node:node /app/apps/organizer/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/organizer/.next/static ./apps/organizer/.next/static
CMD ["node", "apps/organizer/server.js"]

FROM web AS scanner
COPY --from=build --chown=node:node /app/apps/scanner/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/scanner/.next/static ./apps/scanner/.next/static
COPY --from=build --chown=node:node /app/apps/scanner/live.mjs ./apps/scanner/live.mjs
COPY --from=build --chown=node:node /app/node_modules/ws ./node_modules/ws
CMD ["node", "apps/scanner/live.mjs"]
