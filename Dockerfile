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

# Install server dependencies
WORKDIR /app/server
COPY server/package*.json ./
RUN npm install --omit=dev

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
