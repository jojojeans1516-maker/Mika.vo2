FROM node:22-slim
WORKDIR /app
COPY package.json server.js index.html ./
ENV NODE_ENV=production
USER node
CMD ["node", "server.js"]
