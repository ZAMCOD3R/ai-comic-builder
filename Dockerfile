FROM node:22-bookworm-slim

ENV NODE_ENV=production
ENV PORT=3000
ENV DISABLE_STANDALONE=1
ENV DATABASE_URL=file:/app/data/aicomic.db
ENV UPLOAD_DIR=/app/uploads
ENV STORYBOOK_RENDER_BROWSER=/usr/bin/chromium

WORKDIR /app

# Install Chromium, FFmpeg, Telugu/Indic/Latin fonts (Noto), and SQLite build deps
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    ffmpeg \
    fonts-noto-core \
    fonts-noto-extra \
    python3 \
    make \
    g++ \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@latest --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN mkdir -p /app/data /app/uploads && pnpm build

EXPOSE 3000
CMD ["pnpm", "start"]
