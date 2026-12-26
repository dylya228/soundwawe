FROM node:22-slim

WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN node scripts/generate-icons.js && npm run build

ENV PORT=3845
EXPOSE 3845

CMD ["node", "server/index.js"]
