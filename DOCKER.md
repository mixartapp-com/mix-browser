# MIX Search — Docker Deployment

## Быстрый запуск

### 1. Установите Docker

- Windows: [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- Linux: `sudo apt install docker.io docker-compose-plugin`

### 2. Запустите поисковую систему

```bash
cd D:\Projects\Devs\mix
docker compose up -d
```

### 3. Проверьте работу

```bash
# Health check
curl http://localhost/api/health

# Поиск
curl "http://localhost/api/search?q=браузер"

# Статистика
curl http://localhost/api/stats
```

### 4. Откройте веб-интерфейс

Откройте `http://localhost/` в браузере.

## Архитектура доменной сети

```
┌─────────────────────────────────────────────┐
│              Docker Network: mix-network     │
│                                             │
│  ┌──────────────┐     ┌──────────────┐     │
│  │ mix-search   │     │ mix-nginx    │     │
│  │ (Node.js)    │◄────│ (Nginx)      │     │
│  │ Port 3456    │     │ Port 80/443  │     │
│  └──────┬───────┘     └──────┬───────┘     │
│         │                    │             │
│         │   ┌────────────┐   │             │
│         └───│ mix-search │   │             │
│             │ -data      │   │             │
│             │ (volume)   │   │             │
│             └────────────┘   │             │
└─────────────────────────────┼─────────────┘
                              │
                    ┌─────────┴─────────┐
                    │  Хост (Windows)   │
                    │  localhost:80     │
                    └───────────────────┘
```

## Доменная сеть

- **mix-search.local** — доменное имя поискового сервера (через Nginx)
- **mix-search** — имя контейнера в Docker-сети
- **mix-network** — изолированная Docker-сеть для всех сервисов

## Управление

```bash
# Запуск
docker compose up -d

# Остановка
docker compose down

# Просмотр логов
docker compose logs -f mix-search

# Перезапуск
docker compose restart mix-search

# Полная очистка (включая данные)
docker compose down -v
```

## Переменные окружения

| Переменная | Значение по умолчанию | Описание |
|------------|----------------------|----------|
| `MIX_SEARCH_HOST` | `0.0.0.0` | Хост сервера |
| `MIX_SEARCH_PORT` | `3456` | Порт сервера |
| `MIX_DATA_DIR` | `/app/search-engine/data` | Директория данных |
| `MIX_ENABLE_HTTPS` | `false` | Включить HTTPS (порт 3457) |
| `MIX_DOMAIN_URL` | — | Доменный URL для оболочки MIX Browser (включает https-only) |

## Доменная привязка (Domain Attachment)

Полная инструкция: `DOMAIN_SETUP.md`.

- **TLS 1.2+ / 1.3** — nginx, сильные шифры
- **HSTS** — `max-age=31536000; includeSubDomains; preload`
- **HTTP→HTTPS редирект** — на 80 → 443
- **CSP** — `default-src 'self'; script-src 'self'; ...; frame-ancestors 'none'`
- **X-Frame-Options: DENY**, **Referrer-Policy: no-referrer**
- **Permissions-Policy** — блокировка камеры, GPS, микрофона, и т.д.
- **Cross-Origin-Opener-Policy: same-origin**
- **Cache-Control: no-store** — результаты поиска не кэшируются
- **Rate limiting** — 10 r/s на API на уровне nginx + 60/min на уровне приложения

## Интеграция с MIX Browser

Браузер автоматически обнаруживает внешний поисковый сервер (Docker) на `localhost:3456`. Если сервер доступен — браузер использует его. Иначе запускает локальный.

Для принудительного использования Docker-сервера:
```bash
set MIX_SEARCH_HOST_EXTERNAL=localhost
set MIX_SEARCH_PORT_EXTERNAL=3456
npm start
```

При доменной привязке (`MIX_DOMAIN_URL=https://mix.example.com`) оболочка открывается на вашем домене
поверх Nginx — см. `DOMAIN_SETUP.md`.

## Безопасность

- Изолированная Docker-сеть
- Rate limiting на уровне приложения (60 запросов/минуту на IP)
- Безопасный поиск (фильтрация контента)
- Отсутствие отслеживания пользователей
- Локальное хранение данных (volume)
- **Electron-оболочка**: `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`
