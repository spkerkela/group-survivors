FROM docker.io/library/node:26-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=secret,id=ca_cert \
    if [ -f /run/secrets/ca_cert ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca_cert; fi && \
    npm ci --no-audit --no-fund

COPY tsconfig.json ./
COPY common/ common/
COPY server/ server/
COPY web-client/ web-client/
ENV HOST=0.0.0.0
EXPOSE 4000 1234
CMD ["bash", "-ec", "npm run server & npm run web-client -- --host 0.0.0.0 & wait -n"]
