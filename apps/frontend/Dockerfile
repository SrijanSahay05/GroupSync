FROM node:20-alpine AS base
WORKDIR /app

# ── Development ───────────────────────────────────────────────────────────────
FROM base AS development
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 5173
CMD ["npm", "run", "dev"]

# ── Build ─────────────────────────────────────────────────────────────────────
FROM base AS builder
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# ── Production (static files only — served by Nginx) ─────────────────────────
FROM alpine:3.19 AS production
COPY --from=builder /app/dist /app/dist
VOLUME /app/dist
CMD ["true"]
