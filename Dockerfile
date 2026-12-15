FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./

RUN npm ci --legacy-peer-deps

COPY . .

# Accept build-time environment variables from Coolify/Docker
ARG VITE_API_URL
ARG VITE_API_BASE_URL
ARG VITE_APP_NAME
ARG VITE_APP_VERSION
ARG VITE_WEB_COOKIE_AUTH_ENABLED=false
ARG VITE_GOOGLE_MAPS_KEY
ARG VITE_GOOGLE_MAP_ID

# Use provided build argument if given, otherwise fallback to staging backend
ENV VITE_API_URL=${VITE_API_URL:-https://staging-api.finonest.org/api}
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL:-https://staging-api.finonest.org}
ENV VITE_APP_NAME=${VITE_APP_NAME:-"Finonest Admin Portal"}
ENV VITE_APP_VERSION=${VITE_APP_VERSION:-1.0.0}
ENV VITE_WEB_COOKIE_AUTH_ENABLED=${VITE_WEB_COOKIE_AUTH_ENABLED}
ENV VITE_GOOGLE_MAPS_KEY=${VITE_GOOGLE_MAPS_KEY}
ENV VITE_GOOGLE_MAP_ID=${VITE_GOOGLE_MAP_ID}
ENV STRICT_PROD_API_URL=true

RUN npm run build

FROM nginx:alpine

ENV BACKEND_ORIGIN=https://staging-api.finonest.org
ENV BACKEND_HOST=staging-api.finonest.org

COPY --from=builder /app/dist /usr/share/nginx/html

COPY nginx.conf /etc/nginx/templates/default.conf.template

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
