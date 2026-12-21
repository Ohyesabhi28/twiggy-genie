# API + MCP server (the web app deploys separately, e.g. Vercel, with NEXT_PUBLIC_API_URL pointing here)
FROM node:22-slim
WORKDIR /app
COPY server/package*.json ./
RUN npm ci --omit=dev=false
COPY server/ ./
ENV NODE_ENV=production PORT=8787 NODE_NO_WARNINGS=1
EXPOSE 8787
CMD ["npx", "tsx", "src/index.ts"]
