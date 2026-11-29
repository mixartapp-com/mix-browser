#!/usr/bin/env bash
# MIX Search — Развертывание в публичную сеть (Linux)
# Запускать с правами root или sudo

set -e

echo "[MIX] Проверка Node.js..."
if ! command -v node &> /dev/null; then
    echo "[ERROR] Node.js не установлен"
    exit 1
fi

cd "$(dirname "$0")/.."

mkdir -p logs

echo "[MIX] Генерация самоподписанного TLS-сертификата..."
node -e "const {generateSelfSignedCert}=require('./search-engine/https-cert'); generateSelfSignedCert();"

echo "[MIX] Настройка фаервола (ufw)..."
if command -v ufw &> /dev/null; then
    ufw allow 3456/tcp
    ufw allow 3457/tcp
    ufw allow 80/tcp
    ufw allow 443/tcp
fi

echo "[MIX] Запуск поискового сервера в режиме публичного доступа..."
export MIX_SEARCH_HOST=0.0.0.0
export MIX_SEARCH_PORT=3456
export MIX_HTTPS_PORT=3457
export MIX_ENABLE_HTTPS=true
export MIX_PUBLIC_HOST=https://suruuk.ru
export MIX_DOMAIN_URL=https://suruuk.ru

nohup node search-engine/server.js > logs/search-server.log 2>&1 &
echo $! > logs/search-server.pid

echo "[MIX] Поисковый сервер запущен на http://0.0.0.0:3456 и https://0.0.0.0:3457"
echo "[MIX] Настройте nginx по файлу nginx-suruuk.conf для SSL-прокси suruuk.ru"
echo "[MIX] Для Let's Encrypt: certbot --nginx -d suruuk.ru -d www.suruuk.ru"
echo "[MIX] Откройте в браузере: https://suruuk.ru"

# Папка logs создаётся в начале (перед запуском сервера)
true