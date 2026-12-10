# Balls of Neon — container image
# One `docker run` on any machine or cheap hosted container gets you a working app.
FROM node:22-slim

# ffmpeg is the only system dependency; canvas ships prebuilt binaries for linux-x64
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# dependencies first, so rebuilds are cached
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund || npm install --omit=dev --no-audit --no-fund

# app + committed data + fonts
COPY . .
RUN mkdir -p media/audio media/uploads data/cache

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

# generated renders and uploads must survive the container
VOLUME ["/app/media"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
