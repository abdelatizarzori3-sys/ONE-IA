FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends tor ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY server.js ./
COPY torrc /etc/tor/torrc
RUN mkdir -p /var/lib/tor && chown -R debian-tor:debian-tor /var/lib/tor
ENV NODE_ENV=production
EXPOSE 8080
USER debian-tor
CMD ["sh", "-c", "tor -f /etc/tor/torrc & exec node server.js"]
