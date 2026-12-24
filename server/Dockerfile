FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
RUN mkdir -p uploads && chown -R node:node /app
USER node
EXPOSE 5500
CMD ["node", "src/index.js"]
