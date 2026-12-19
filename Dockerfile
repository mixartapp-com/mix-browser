# MIX Search Engine — Docker Image
# Базовый образ: Node.js 24 LTS (Alpine для минимального размера)
FROM node:24-alpine

# Метаданные
LABEL maintainer="MIX Team"
LABEL description="MIX Search Engine — приватный поисковый движок"
LABEL version="1.2.107"

# Рабочая директория
WORKDIR /app

# Копируем package.json и package-lock.json
COPY package.json package-lock.json* ./

# Устанавливаем только production зависимости
RUN npm install --omit=dev --no-audit --no-fund 2>&1 | tail -5

# Копируем исходный код поискового движка
COPY search-engine/ ./search-engine/

# Создаём директорию для данных (volume mount)
RUN mkdir -p /app/search-engine/data

# Переменные окружения
ENV NODE_ENV=production
ENV MIX_SEARCH_HOST=0.0.0.0
ENV MIX_SEARCH_PORT=3456
ENV MIX_DATA_DIR=/app/search-engine/data
ENV MIX_ENABLE_HTTPS=false

# Открываем порт
EXPOSE 3456

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3456/api/stats || exit 1

# Точка входа: инициализация индекса + запуск сервера
CMD ["sh", "-c", "node search-engine/init-index.js && node search-engine/server.js"]
