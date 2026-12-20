# Stage 1: Build native dependencies (sqlite3)
FROM node:22-alpine AS builder

RUN apk add --no-cache python3 make g++

WORKDIR /usr/src/app

COPY package*.json ./

RUN npm ci --only=production

# Stage 2: Production Runner
FROM node:22-alpine

WORKDIR /app

RUN mkdir -p /app/data && chown -R node:node /app

COPY --chown=node:node --from=builder /usr/src/app/node_modules ./node_modules
COPY --chown=node:node package*.json ./
COPY --chown=node:node src ./src

USER node

EXPOSE 4000

ENV PORT=4000
ENV NODE_ENV=production

CMD ["node", "src/app.js"]
