# The website, then the API that serves it
FROM node:22-slim AS site
WORKDIR /site
COPY frontend/package*.json ./
RUN npm ci
COPY frontend .
RUN npm run build

FROM python:3.13-slim
WORKDIR /app/backend
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend .
COPY --from=site /site/dist ../frontend/dist
RUN useradd dastak && mkdir -p ../docs ../frontend/src/data && chown -R dastak /app
USER dastak
EXPOSE 8000
CMD ["uvicorn", "dastak.api:app", "--host", "0.0.0.0", "--port", "8000"]
