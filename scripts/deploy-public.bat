@echo off
REM MIX Search — Развертывание в публичную сеть (Windows)
REM Запускать от имени администратора

echo [MIX] Проверка Node.js...
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Node.js не установлен. Скачайте с https://nodejs.org/
    pause
    exit /b 1
)

echo [MIX] Генерация самоподписанного TLS-сертификата...
cd /d "%~dp0.."
if not exist logs md logs 2>nul
node -e "const {generateSelfSignedCert}=require('./search-engine/https-cert'); generateSelfSignedCert();"

echo [MIX] Запуск поискового сервера в режиме публичного доступа...
set MIX_SEARCH_HOST=0.0.0.0
set MIX_SEARCH_PORT=3456
set MIX_HTTPS_PORT=3457
set MIX_ENABLE_HTTPS=true
set MIX_PUBLIC_HOST=https://suruuk.ru
set MIX_DOMAIN_URL=https://suruuk.ru

start "MIX Search" node search-engine/server.js

echo [MIX] Поисковый сервер запущен на http://0.0.0.0:3456 и https://0.0.0.0:3457
echo [MIX] Настройте nginx по файлу nginx-suruuk.conf для SSL-прокси suruuk.ru
echo [MIX] Для Let's Encrypt: certbot --nginx -d suruuk.ru -d www.suruuk.ru
echo [MIX] Откройте в браузере: https://suruuk.ru
pause