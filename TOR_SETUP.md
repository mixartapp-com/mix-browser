# Настройка Tor-шифрования в MIX Browser

MIX Browser не содержитown сети Tor. Для работы режима Tor нужен отдельно установленный Tor, который выступает локальным SOCKS5-прокси. Браузер перенаправляет трафик через этот прокси.

---

## Windows

### Вариант А — Tor Browser Bundle (рекомендуется)
1. Скачайте [Tor Browser](https://www.torproject.org/download/) с официального сайта.
2. Запустите Tor Browser. Дождитесь подключения к сети Tor.
3. Tor Browser открывает SOCKS5-прокси на `127.0.0.1:9150`.
4. В MIX Browser: **Настройки → Прокси Tor** → укажите `127.0.0.1:9150`.
5. Включите переключатель **Tor-шифрование**.
6. Tor Browser должен оставаться запущенным.

### Вариант Б — standalone Tor (постоянная работа)
1. Скачайте [Tor Expert Bundle](https://www.torproject.org/download/) для Windows.
2. Настройте `torrc`:
   ```
   SOCKSPort 9050
   Log notice file tor.log
   ```
3. Запустите `tor.exe`.
4. В MIX Browser укажите `127.0.0.1:9050`.

Скрипт проверки: `scripts\setup-tor-windows.ps1`

---

## Linux

```bash
# Debian / Ubuntu
sudo apt update && sudo apt install -y tor
sudo systemctl enable --now tor

# Fedora
sudo dnf install -y tor
sudo systemctl enable --now tor

# Arch
sudo pacman -S tor
sudo systemctl enable --now tor
```

Tor открывает SOCKS5-прокси на `127.0.0.1:9050`.
В MIX Browser укажите `127.0.0.1:9050` и включите Tor.

Скрипт настройки: `scripts/setup-tor-linux.sh`

---

## Android

1. Установите **Orbot** (Tor для Android) из Google Play или F-Droid.
2. Запустите Orbot и включите прокси/VPN-режим.
3. Orbot открывает локальный SOCKS5-прокси на `127.0.0.1:9050`.
4. В MIX Browser укажите `127.0.0.1:9050` и включите Tor.

Без Orbot полноценное Tor-шифрование внутри приложения невозможно (Android WebView не позволяет перехватывать системный трафик).

---

## iOS

1. Установите **Onion Browser** из App Store — это браузер на базе Tor.
2. Альтернативно используйте **Orbot** (если доступен в вашем регионе) для локального SOCKS5-прокси.
3. В MIX Browser укажите `127.0.0.1:9050` и включите Tor, если используется Orbot.

> Apple ограничивает сторонние приложения в перенаправлении системного трафика. Полноценный Tor на iOS лучше использовать через Onion Browser.

---

## Проверка работы

Откройте в MIX Browser страницу:
```
https://check.torproject.org/
```
Если всё настроено верно, сайт подтвердит, что вы выходите в интернет через сеть Tor.

---

## Решение проблем

| Проблема | Решение |
|----------|---------|
| Порт 9050/9150 не отвечает | Убедитесь, что Tor (или Tor Browser / Orbot) запущен |
| Сайты не открываются в режиме Tor | Некоторые сайты блокируют выходные узлы Tor; попробуйте обновить цепочку (в Tor Browser — кнопка "Новая цепочка") |
| Медленная загрузка | Это нормально для Tor — трафик проходит через 3 узла |
| Индикатор "Tor недоступен" | Проверьте порт прокси в настройках и перезапустите MIX Browser |
