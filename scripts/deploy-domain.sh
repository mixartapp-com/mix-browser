#!/usr/bin/env bash
# MIX Browser — доменное прикрепление поисковика (Вариант Б)
# Запускать НА СЕРВЕРЕ (Beget/VPS), куда указывает домен. Требует root/sudo.
#
# Использование:
#   DOMAIN=suruuk.ru APP_PATH=/var/www/suruk bash scripts/deploy-domain.sh
# или с значениями по умолчанию:
#   bash scripts/deploy-domain.sh
#
# Переменные окружения (с дефолтами):
#   DOMAIN              — домен (default: suruuk.ru)
#   APP_PATH            — путь к проекту на сервере (default: /var/www/suruk)
#   CERTBOT_EMAIL       — email для Let's Encrypt (default: пусто -> --register-unsafely-without-email)
#   MIX_SEARCH_PORT     — порт поисковика (default: 3456)
#   MIX_HTTPS_PORT      — HTTPS порт (default: 3457)
#   MIX_ENABLE_HTTPS    — standalone HTTPS (default: false, TLS на Nginx)
set -euo pipefail

DOMAIN="${DOMAIN:-suruuk.ru}"
APP_PATH="${APP_PATH:-/var/www/suruk}"
CERTBOT_EMAIL="${CERTBOT_EMAIL:-}"
MIX_SEARCH_PORT="${MIX_SEARCH_PORT:-3456}"
MIX_HTTPS_PORT="${MIX_HTTPS_PORT:-3457}"
MIX_ENABLE_HTTPS="${MIX_ENABLE_HTTPS:-false}"

echo "========================================"
echo " MIX Browser — доменное прикрепление"
echo " Домен: ${DOMAIN}"
echo " Путь:  ${APP_PATH}"
echo "========================================"

# 1. Проверка root
if [ "$(id -u)" -ne 0 ]; then
  echo "[ERROR] Запускать от root или через sudo" >&2
  exit 1
fi

# 2. Проверка Node.js
if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js не установлен. Установите Node.js 18+ (nvm/apt/dnf)." >&2
  exit 1
fi
echo "[OK] Node.js: $(node --version)"

# 3. Проверка/установка Nginx
if ! command -v nginx >/dev/null 2>&1; then
  echo "[MIX] Nginx не найден, устанавливаю..."
  if command -v apt-get >/dev/null 2>&1; then
    apt-get update && apt-get install -y nginx
  elif command -v dnf >/dev/null 2>&1; then
    dnf install -y nginx
  else
    echo "[ERROR] Установите Nginx вручную" >&2
    exit 1
  fi
fi
echo "[OK] Nginx: $(nginx -v 2>&1)"

# 4. Проверка/установка Docker (опционально)
DOCKER_OK=0
if command -v docker >/dev/null 2>&1; then
  DOCKER_OK=1
  echo "[OK] Docker: $(docker --version)"
fi

# 5. Клонирование/обновление проекта
if [ ! -d "${APP_PATH}" ]; then
  echo "[MIX] Клонирую проект в ${APP_PATH}..."
  mkdir -p "$(dirname "${APP_PATH}")"
  git clone https://github.com/your-org/mix-browser.git "${APP_PATH}" 2>/dev/null || {
    echo "[WARN] git clone не удался — скопируйте проект вручную в ${APP_PATH}"
  }
fi
cd "${APP_PATH}"

# 6. TLS-сертификат Let's Encrypt
mkdir -p certs logs
if [ ! -f "certs/fullchain.pem" ] || [ ! -f "certs/privkey.pem" ]; then
  echo "[MIX] Получаю TLS-сертификат Let's Encrypt для ${DOMAIN}..."
  if command -v certbot >/dev/null 2>&1; then
    if [ -n "${CERTBOT_EMAIL}" ]; then
      certbot certonly --standalone --agree-tos --non-interactive -m "${CERTBOT_EMAIL}" -d "${DOMAIN}"
    else
      certbot certonly --standalone --agree-tos --register-unsafely-without-email -d "${DOMAIN}"
    fi
    cp "/etc/letsencrypt/live/${DOMAIN}/fullchain.pem" certs/fullchain.pem
    cp "/etc/letsencrypt/live/${DOMAIN}/privkey.pem" certs/privkey.pem
    echo "[OK] Сертификаты скопированы в certs/"
  else
    echo "[WARN] certbot не найден. Установите: apt install certbot  (или acme.sh)."
    echo "[WARN] Или положите fullchain.pem + privkey.pem в ${APP_PATH}/certs/ вручную."
  fi
fi

# 7. nginx-mix.conf — подстановка домена и путей
if [ -f nginx-mix.conf ]; then
  # server_name
  sed -i "s/server_name .*;/server_name ${DOMAIN};  # ваш домен/" nginx-mix.conf
  # cert paths уже fullchain.pem/privkey.pem — совпадает с compose
  echo "[OK] nginx-mix.conf обновлён (server_name ${DOMAIN})"
fi

# 8. Запуск MIX Search
if [ "${DOCKER_OK}" = "1" ] && [ -f docker-compose.yml ]; then
  echo "[MIX] Запускаю через Docker..."
  docker compose up -d
  echo "[MIX] Ожидаю healthcheck..."
  for i in $(seq 1 30); do
    if docker compose exec -T mix-search wget --no-verbose --tries=1 --spider http://127.0.0.1:3456/api/stats >/dev/null 2>&1; then
      echo "[OK] MIX Search запущен (health OK)"
      break
    fi
    sleep 2
  done
else
  echo "[MIX] Docker не найден — запускаю MIX Search напрямую..."
  npm install --omit=dev --no-audit --no-fund 2>&1 | tail -3
  node search-engine/init-index.js || echo "[WARN] init-index не удался"
  export NODE_ENV=production
  export MIX_SEARCH_HOST=127.0.0.1
  export MIX_SEARCH_PORT=3456
  export MIX_ENABLE_HTTPS=false
  export MIX_DATA_DIR="${APP_PATH}/search-engine/data"
  export MIX_PUBLIC_HOST="https://${DOMAIN}"
  nohup node search-engine/server.js > logs/search-server.log 2>&1 &
  echo $! > logs/search-server.pid
  echo "[MIX] MIX Search запущен (PID $(cat logs/search-server.pid))"
fi

# 9. Настройка Nginx (reverse proxy + TLS)
if [ -f nginx-mix.conf ]; then
  cp nginx-mix.conf /etc/nginx/conf.d/default.conf 2>/dev/null || cp nginx-mix.conf /etc/nginx/sites-enabled/mix 2>/dev/null
  # сертификаты
  mkdir -p /etc/nginx/ssl
  cp "${APP_PATH}/certs/fullchain.pem" /etc/nginx/ssl/fullchain.pem 2>/dev/null || true
  cp "${APP_PATH}/certs/privkey.pem" /etc/nginx/ssl/privkey.pem 2>/dev/null || true
  nginx -t && (systemctl reload nginx 2>/dev/null || service nginx reload 2>/dev/null || nginx -s reload)
  echo "[OK] Nginx настроен и перезагружен"
fi

# 10. Проверка
echo ""
echo "========================================"
echo " Проверка"
echo "========================================"
echo " curl -I https://${DOMAIN}/"
curl -sI "https://${DOMAIN}/" 2>/dev/null | head -8 || echo "[WARN] curl недоступен — проверьте вручную"
echo ""
echo " curl https://${DOMAIN}/api/search/health"
curl -s "https://${DOMAIN}/api/search/health" 2>/dev/null | head -c 200 || echo "[WARN] health check недоступен"
echo ""
echo "========================================"
echo " Готово. Домен: https://${DOMAIN}"
echo " Поисковый сервер: https://${DOMAIN}/api/search"
echo " MIX Search: https://${DOMAIN}/"
echo "========================================"
echo ""
echo "В приложении MIX Browser:"
echo "  Настройки → Поисковый движок → Поисковик: https://${DOMAIN}"
echo "  Принудительный HTTPS: включить"
echo "  Привязка домена (оболочка): выключена (простой Вариант Б) или включена (полный)"
echo "  MIX_SEARCH_HOST_EXTERNAL=${DOMAIN}"
echo "  MIX_SEARCH_PORT_EXTERNAL=443"
echo ""
echo "Для подключения env перед запуском приложения:"
echo "  export MIX_SEARCH_HOST_EXTERNAL=${DOMAIN}"
echo "  export MIX_SEARCH_PORT_EXTERNAL=443"
echo "  export MIX_DOMAIN_URL=https://${DOMAIN}   # только если оболочка тоже с домена"
