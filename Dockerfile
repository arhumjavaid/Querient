# Local container run (production is Vercel: see README.md). Builds the dashboard, then runs the backend, which
# serves the API, the widget and the dashboard.
#   docker build --build-arg EXPO_PUBLIC_SUPABASE_URL=... --build-arg EXPO_PUBLIC_SUPABASE_ANON_KEY=... -t shopify-chat .
#   docker run -p 8000:8000 --env-file .env shopify-chat

FROM node:20-bullseye-slim AS webbuild
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY app ./app
COPY components ./components
COPY lib ./lib
COPY assets ./assets
COPY widget ./widget
COPY app.json ./
ARG EXPO_PUBLIC_SUPABASE_URL
ARG EXPO_PUBLIC_SUPABASE_ANON_KEY
RUN test -n "$EXPO_PUBLIC_SUPABASE_URL" && test -n "$EXPO_PUBLIC_SUPABASE_ANON_KEY" && npm run build

FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PORT=8000
WORKDIR /app
COPY requirements.txt ./
RUN pip install -r requirements.txt
COPY backend ./backend
COPY --from=webbuild /web/public ./public
EXPOSE 8000
# --no-access-log: OAuth codes and finish links in query strings never reach the logs.
CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000} --no-access-log"]
