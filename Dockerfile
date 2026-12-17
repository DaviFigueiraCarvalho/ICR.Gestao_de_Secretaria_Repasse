FROM node:22-alpine
WORKDIR /app
COPY server.js package.json ./
COPY public ./public
ENV PORT=3001 ICR_API_URL="https://api.icravivalista.com.br"
EXPOSE 3001
CMD ["node", "server.js"]
