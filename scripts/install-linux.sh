#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

echo "========================================"
echo " MIX Browser — установка (Linux) v1.2.1"
echo "========================================"

# Проверка Node.js
if ! command -v node &>/dev/null; then
  echo "Ошибка: Node.js не установлен. Установите через nvm или пакетный менеджер."
  exit 1
fi

echo "[1/4] Установка зависимостей..."
npm install

echo "[2/4] Инициализация поискового индекса..."
node search-engine/init-index.js || echo "ПРЕДУПРЕЖДЕНИЕ: не удалось инициализировать индекс"

echo "[3/4] Запуск браузера в режиме разработки..."
npx electron . || exit 1

echo "[4/4] Готово."
echo "Для сборки пакетов выполните: npm run dist:linux"

# Подсказка по Tor
echo ""
echo "========================================"
echo " Настройка Tor (Linux)"
echo "========================================"
echo "sudo apt install tor        # Debian/Ubuntu"
echo "sudo systemctl start tor    # запуск сервиса Tor (порт 9050)"
echo "Затем в настройках MIX Browser укажите прокси: 127.0.0.1:9050"