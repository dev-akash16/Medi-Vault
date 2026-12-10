# Stage 1: Build React + Vite Frontend
FROM node:20-slim AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm install
COPY client/ ./
RUN npm run build

# Stage 2: Production Backend + Static Frontend for Google Cloud Run
FROM node:20-slim
WORKDIR /app

# Install runtime libraries required by MongoDB binary (libcurl.so.4, libssl3, ca-certificates)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libcurl4 \
    libssl3 \
    ca-certificates \
    xz-utils \
  && rm -rf /var/lib/apt/lists/*

# Install server dependencies
WORKDIR /app/server
COPY server/package*.json ./
RUN npm install --omit=dev

# Pre-download & cache MongoDB binary inside image so Cloud Run starts in ~2 seconds
ENV MONGOMS_DOWNLOAD_DIR=/app/.mongodb-binaries
RUN mkdir -p /app/.mongodb-binaries && \
    node -e "import('mongodb-memory-server').then(async ({ MongoMemoryServer }) => { const m = await MongoMemoryServer.create(); await m.stop(); console.log('Pre-cached mongod binary!'); })"

# Copy server source
COPY server/ ./

# Copy built frontend static assets
COPY --from=client-builder /app/client/dist /app/client/dist

# Ensure uploads directory exists
RUN mkdir -p /app/server/uploads

ENV NODE_ENV=production
ENV PORT=8080
ENV USE_MEMORY_DB_FALLBACK=true

EXPOSE 8080

CMD ["node", "server.js"]
