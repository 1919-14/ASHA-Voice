# ---- build stage ----
FROM node:20-alpine AS build

WORKDIR /app

# Copy manifests first so dependency installation is cached independently of
# source edits. npm ci requires the committed package-lock.json.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# Empty means same-origin (docker compose/HF). Set it to the HF Space URL when
# this frontend should use HF as its sole backend.
ARG VITE_API_BASE=
ENV VITE_API_BASE=$VITE_API_BASE
RUN npm run build

# ---- runtime stage ----
FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
