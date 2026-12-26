FROM node:24

WORKDIR /usr/src/app

# Install exactly the versions in package-lock.json
COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

EXPOSE 5002

# Default for a standalone container; docker-compose sets NODE_ENV itself.
ENV NODE_ENV=production

USER node

# Not "npm start": that script always sets NODE_ENV=production.
CMD ["node", "index.js"]
