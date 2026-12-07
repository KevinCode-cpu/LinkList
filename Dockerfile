FROM node:24-bookworm-slim AS frontend
WORKDIR /build
COPY Frontend/package.json Frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY Frontend/index.html Frontend/vite.config.js Frontend/postcss.config.js Frontend/tailwind.config.js ./
COPY Frontend/src ./src
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_APP_ID
RUN npm run build

FROM python:3.11-slim-bookworm
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 COOKIE_SECURE=true PORT=10000 WEB_DIST=/app/web
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --uid 10001 --no-create-home linklist
COPY backend/app ./app
COPY backend/certs ./certs
COPY --from=frontend /build/dist ./web
USER linklist
EXPOSE 10000
CMD ["/bin/sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port \"$PORT\""]
