FROM node:26-alpine@sha256:0b8e30cad39525bc7475b098af04fae90f37a981945a51bc129288087ec9129f
WORKDIR /app
COPY --chown=node:node package.json ./
COPY --chown=node:node service ./service
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 8099
CMD ["node","service/server.mjs"]
