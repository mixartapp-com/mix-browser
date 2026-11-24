#!/usr/bin/env bash
# Настройка Tor для MIX Browser на Linux

echo "========================================"
echo " MIX Browser — настройка Tor (Linux)"
echo "========================================"

echo ""
echo "Установка Tor..."
if command -v apt &>/dev/null; then
  sudo apt update && sudo apt install -y tor
elif command -v dnf &>/dev/null; then
  sudo dnf install -y tor
elif command -v pacman &>/dev/null; then
  sudo pacman -S --noconfirm tor
else
  echo "Неизвестный пакетный менеджер. Установите tor вручную."
fi

echo ""
echo "Запуск сервиса Tor..."
sudo systemctl enable --now tor 2>/dev/null || tor &

echo ""
echo "Проверка порта 9050..."
if command -v ss &>/dev/null; then
  ss -ltnp | grep 9050 || echo "Порт 9050 не найден — проверьте, что tor запущен."
elif command -v netstat &>/dev/null; then
  netstat -ltnp | grep 9050 || echo "Порт 9050 не найден."
fi

echo ""
echo "Готово. В настройках MIX Browser укажите прокси: 127.0.0.1:9050"
