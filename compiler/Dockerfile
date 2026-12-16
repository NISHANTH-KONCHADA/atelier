FROM node:24-bookworm-slim

ARG TECTONIC_VERSION=0.17.0
ARG TECTONIC_SHA256=8533d07f9ccbd7a65824b9e0459041bca34af1eb33daba48f59215593753a3b7

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl fontconfig \
  && curl -fsSL -o /tmp/tectonic.tgz "https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%40${TECTONIC_VERSION}/tectonic-${TECTONIC_VERSION}-x86_64-unknown-linux-musl.tar.gz" \
  && echo "${TECTONIC_SHA256}  /tmp/tectonic.tgz" | sha256sum -c - \
  && tar -xzf /tmp/tectonic.tgz -C /usr/local/bin tectonic \
  && rm /tmp/tectonic.tgz \
  && apt-get purge -y curl \
  && apt-get autoremove -y \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY server/core/errors.ts server/core/signing.ts server/core/base64.ts server/core/
COPY server/node/tectonic.ts server/node/tectonic.ts
COPY compiler compiler
COPY templates/master.tex compiler/warmup/starter.tex
RUN chown -R node:node /app

USER node
RUN node compiler/warmup.ts

ENV NODE_ENV=production
EXPOSE 8080
CMD ["node", "compiler/server.ts"]
