FROM node:24-bookworm-slim AS web-build
WORKDIR /build/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY web/ ./
RUN npm run build

FROM python:3.12-slim-bookworm AS api-build
COPY --from=ghcr.io/astral-sh/uv:0.13.15 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_PYTHON_DOWNLOADS=never UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY api/pyproject.toml api/uv.lock api/
RUN uv sync --locked --no-dev --project api

FROM python:3.12-slim-bookworm AS runtime
WORKDIR /app
ENV PATH="/app/api/.venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8080
COPY --from=api-build /app/api/.venv api/.venv
COPY api/app.py api/catalog.py api/model.py api/uploads.py api/
COPY docs/baseline/model-manifest.json docs/baseline/
COPY saved_models/Disease_Classifier.tflite saved_models/
COPY web/catalog-v0.4.json web/
COPY --from=web-build /build/web/dist web/dist
USER 10001:10001
EXPOSE 8080
CMD ["sh", "-c", "exec uvicorn api.app:app --host 0.0.0.0 --port \"$PORT\" --no-proxy-headers --no-access-log"]
