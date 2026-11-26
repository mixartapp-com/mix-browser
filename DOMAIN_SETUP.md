# MIX Browser — Доменная привязка с максимальной безопасностью

Инструкция: как подключить MIX Browser (поисковый сервер + оболочку) к вашему домену `https://mix.example.com`
с уровнем защиты A+ (HSTS с preload, TLS 1.2+, усиленные шифры, CSP, rate-limiting, метки безопасности).

> **Сценарий типичного развёртывания:** поисковый сервер работает в Docker в доменной сети
> `mix-search-engine:3456`, Nginx на хосте слушает 443 (TLS), и оболочка Electron MIX Browser открывается
> на `https://mix.example.com/`.

---

## 1. Предварительные требования

- **Домен** (например, `mix.example.com`) — с A-записью на хост с Docker
- **Сертификат**:
  - **Let's Encrypt** (рекомендуется — максимальная безопасность) — получите через `certbot` или `acme.sh`
  - или самоподписанный (только для теста/интранета) — `node search-engine/https-cert.js`
- **Docker** с доступом к сети (Linux или Windows Docker Desktop)

---

## 2. Получите TLS-сертификаты (Let's Encrypt — рекомендуется)

```bash
# Linux (root) — сертификаты в /etc/letsencrypt/live/mix/
certbot certonly --standalone \
  --register-unsafely-without-email \
  --agree-tos \
  -d mix.example.com \
  --cert-name mix

# Windows (PowerShell, например через acme.sh + WSL или Certbot-for-Windows)
# Скопируйте выходные файлы в certs/
```

Скопируйте сертификаты в `certs/` (имена должны совпадать с `nginx-mix.conf`):

```
certs/
├── fullchain.pem   # fullchain.pem от Let's Encrypt (leaf + intermediate)
└── privkey.pem     # privkey.pem от Let's Encrypt
```
```bash
mkdir -p certs
sudo cp /etc/letsencrypt/live/YOUR_DOMAIN/fullchain.pem certs/fullchain.pem
sudo cp /etc/letsencrypt/live/YOUR_DOMAIN/privkey.pem certs/privkey.pem
```
(Альтернативно `cert.pem` + `key.pem`, но тогда замените `ssl_certificate*` в `nginx-mix.conf`.)

**Почему Let's Encrypt:**
- Бесплатно + автоматическое обновление (90 дней → обновляйте раз в месяц)
- Гарантирует браузерную валидность сертификата (trust store Apple/Microsoft/Mozilla)
- `preload` и `includeSubDomains` с HSTS поддерживаются только с Let's Encrypt в списках preload

Для самоподписанных: `node search-engine/https-cert.js` (предупреждения браузера неизбежны — хорошо только для теста).

---

## 3. Nginx — защищённый reverse proxy (`nginx-mix.conf`)

`nginx-mix.conf` — это максимально жёсткий конфиг:

| Функция | Настройка |
|---------|-----------|
| **TLS** | `TLSv1.2 + TLSv1.3`, сильные шифры (`HIGH:!aNULL:!MD5:!RC4:!3DES`), `ssl_prefer_server_ciphers off` |
| **HSTS** | `max-age=31536000; includeSubDomains; preload` (1 год) |
| **Редирект** | `http:80 → https:443` (301) |
| **CSP** | Установлен на все ответы — см. строки `add_header X-Content-Security-Policy` |
| **X-Frame-Options: DENY** | Страница поиска не во встраиваемых фреймах |
| **X-XSS-Protection** | `1; mode=block` |
| **Referrer-Policy: no-referrer** | Максимальная анонимность (privacy-first) |
| **Permissions-Policy** | Блокировка камеры/микрофона/GPS/файлов/съёмки |
| **Cache-Control: no-store** | Результаты поиска не кэшируются прокси/браузером |
| **OCSP stapling** | `ssl_stapling on` + `ssl_stapling_verify on` |
| **TLS session tickets** | Отключены (`ssl_session_tickets off`) |
| **Rate limiting** | `limit_req_zone` → API-лимит 10 r/s |
| **HTTP method hardening** | `deny all` на системные файлы (`location ~ /\.`) |

```bash
# Проверка конфига nginx (из Docker):
docker run --rm -v "${PWD}:/app" nginx:alpine sh -c \
  "cp /app/nginx-mix.conf /etc/nginx/conf.d/default.conf && nginx -t"
```

Примечание: сертификаты в `nginx-mix.conf` указаны как `/etc/nginx/ssl/fullchain.pem` и `/etc/nginx/ssl/privkey.pem`;
docker-compose монтирует `./certs` → `/etc/nginx/ssl`. Положите в `certs/` `fullchain.pem` + `privkey.pem`.
Если вы сохраняете их как `cert.pem`/`key.pem`, настройте:

```nginx
ssl_certificate /etc/nginx/ssl/cert.pem;
ssl_certificate_key /etc/nginx/ssl/key.pem;
```

Не забудьте заменить `server_name mix-browser.local;` в `nginx-mix.conf` на ваш домен (например `mixart.dpdns.org`).

---

## 4. Docker Compose — запуск сервера в доменной сети

```bash
# В корне репозитория:
docker compose up -d

# Проверка:
docker compose logs -f mix-nginx
docker compose ps
```

После запуска:
- **Внутри сети:** `https://mix-search-engine:3456/` (поисковый бэкенд)
- **Внешний доступ:** `https://mix.example.com/` (через Nginx)
- **Health check:** `curl -I https://mix.example.com/api/search/health`

> Поисковый бэкенд (mix-search-engine) работает сам на HTTP внутри docker-сети —
> TLS оканчивается на Nginx. Это безопасно, так как сеть `mix-network` изолирована
> и доступна только из контейнеров Docker.

### 4.1. Важное уточнение (семантика поисковика и конфликт `/`)

- **«Поисковик» (`searchServerUrl`)** ≠ **«Привязка домена» (`domain`, оболочка)**:
  - `searchServerUrl` — какой сервер отвечает на поиск. По умолчанию `http://127.0.0.1:3456`.
    Поисковый запрос открывает `searchServer + '/?q=...'`, а MIX Search отдаёт `search.html` на `/`
    и `/api/search`. `searchServerUrl=https://mixart.dpdns.org` → `https://mixart.dpdns.org/?q=...`.
    (Обрезка trailing slash сделана в `navigateTo`.) Оболочку при этом можно оставить локальной.
  - `domain.url` — с какого URL грузится сама **оболочка MIX Browser** (`getShellUrl`, `MIX_DOMAIN_URL`).
    Это отдельная опция, не обязательная для поисковика.
- **Конфликт `/`.** MIX Search server сам отдаёт на `/` **MIX Search page**, а оболочка MIX Browser
  тоже хочет `/`. Поэтому:
  - **Простой режим (рекомендуемый):** `https://DOMAIN/` + `/api/*` → MIX Search;
    `searchServerUrl=https://DOMAIN`; **привязку домена оболочки НЕ включать**.
  - **Оболочка тоже с домена:** отделить пути/поддомены, либо отдавать оболочку на `/`
    и поиск отдельно (поддомен/порт + `/api` + `/search`), либо оставить поисковик локальным.
- **CSP.** Оболочка ходит через **IPC** (`window.mixAPI` → `ipcRenderer.invoke` → `main.js`),
  а не renderer `fetch`, поэтому `connect-src` не блокирует поиск по домену; MIX Search page —
  same-origin `/api`. Если оболочка с домена, `script-src 'self' 'unsafe-inline'`,
  `style-src 'self' 'unsafe-inline'`, `img-src 'self' data:`, `font-src 'self'`, а `preload.js`
  загружает Electron локальным. Доменный TLS не самоподписанный, иначе `unable to verify the first certificate`.
- **Внешний поисковый сервер.** `main.js` проверяет `MIX_SEARCH_HOST_EXTERNAL` + `MIX_SEARCH_PORT_EXTERNAL`
  (по умолчанию `127.0.0.1:3456`) raw-TCP-соединением; если он доступен — не поднимает локальный
  (обычно `MIX_SEARCH_PORT_EXTERNAL=443` за Nginx). `searchServerUrl`/`MIX_DOMAIN_URL` всё равно
  указывает, куда ходить. Локальный сервер всегда поднимается как запасной вариант.
- **Защита от чёрного экрана.** `getShellUrl()` учитывает `domain.enabled`, только `https:`;
  `browser:set-config` сохраняет `domain`; при ошибке загрузки удалённой оболочки (`did-fail-load`,
  `loadURL` reject) или после загрузки `!.shell || !title.includes('MIX BROWSER')` — откат к
  локальному `file://` shell; если оболочка с домена — проверьте, что `/` отдаёт именно
  **MIX Browser shell**, а не MIX Search.

---

## 5. Привязка оболочки MIX Browser к домену

### 5.1. Настройка в интерфейсе (Settings → Поисковый движок)

1. Запустите MIX Browser (`npm start` или портативная версия)
2. **Настройки → Поисковый движок → Поисковик**: укажите `https://mix.example.com`
3. **Вкладка «Общее» → Приватность → Привязка домена (Domain Attachment)**: включите `mix.example.com`
4. **HTTPS-only** — обязательно включите

После сохранения оболочка откроется на `https://mix.example.com/` (перезапустите приложение).

### 5.2. Настройка через переменные окружения (альтернатива)

```bash
# Windows PowerShell
$env:MIX_DOMAIN_URL = "https://mix.example.com"
$env:MIX_SEARCH_HOST_EXTERNAL = "mix-search-engine"   # docker-сеть или localhost
$env:MIX_SEARCH_PORT_EXTERNAL = "3456"
npm start
```

```bash
# Linux/macOS
export MIX_DOMAIN_URL="https://mix.example.com"
npm start
```

---

## 6. Проверка безопасности

```bash
# 1. TLS 1.2+ и сильные шифры
curl -vk --tlsv1.2 https://mix.example.com/ 2>&1 | grep -E "TLS|cipher|SSL"

# 2. HSTS (должен быть в ответе)
curl -sI https://mix.example.com/ | grep -i "strict-transport"
# → Strict-Transport-Security: max-age=31536000; includeSubDomains; preload

# 3. CSP и остальные security-заголовки
curl -sI https://mix.example.com/api/search/health | grep -iE "content-security|x-frame|referrer|permissions-policy|cross-origin"

# 4. Переход HTTP→HTTPS
curl -sI http://mix.example.com/ | grep -i location
# → location: https://mix.example.com/

# 5. Проверка A+ (testssl.sh / SSL Labs)
```

Целевые метки безопасности:
- **HSTS**: `max-age=31536000; includeSubDomains; preload` ✅ (в браузерных базах preload)
- **CSP**: `default-src 'self'; script-src 'self'; ... frame-ancestors 'none'`
- **X-Frame-Options: DENY** ✅
- **X-Content-Type-Options: nosniff** ✅
- **Referrer-Policy: no-referrer** ✅
- **Cache-Control: no-store** на ответах API

---

## 7. Безопасность в сочетании с Tor (опционально)

1. Включите Tor-шифрование в настройках (SOCKS5 на Tor Browser, Orbot, standalone Tor)
2. Доменная привязка работает независимо от Tor — Tor обеспечивает
   анонимность исходящего трафика из оболочки к внешним сайтам
3. Nginx всё ещё работает на 443 для поискового сервера (бэкенд — внутри Docker, отдельно от Tor)

---

## 8. Ограничения / как укрепить

- **CSP** оболочки включает `'unsafe-inline'` для скриптов — проект использует много инлайн-обработчиков `onclick`.
  Для максимальной прочности (целевой CSP `script-src 'self'`) — рефакторите `onclick="..."` в `data-action` + delegated listener.
- **Порт 3457** (standalone HTTPS mode сервера) отключён в Docker — nginx обеспечивает TLS на 443.
- **Rate limiting бэкенда** (60 r/min на IP) — активен внутри docker-сети для `127.0.0.1`
  (по умолчанию). Для публичного домена можно усилить через env `MIX_RATE_LIMIT_*`.

---

## 9. Чек-лист привязки домена

- [ ] Домен на A-записи указывает на хост
- [ ] Let's Encrypt сертификаты в `certs/` (`fullchain.pem` + `privkey.pem`; или `cert.pem`+`key.pem` с правкой nginx)
- [ ] `docker compose up -d` — доступно на `https://mix-search-engine:3456` (в сети)
- [ ] Nginx проверен (`nginx -t`)
- [ ] `curl -I https://mix.example.com/` — HSTS, X-Frame-Options: DENY
- [ ] Оболочка: включена привязка домена + поисковик = `https://mix.example.com`
- [ ] Поиск из оболочки работает (результаты открываются во вкладке)
- [ ] SSL Labs / testssl.sh: уровень **A+**

---

*Сопутствующие документы: [README.md](README.md), [DOCKER.md](DOCKER.md), [TOR_SETUP.md](TOR_SETUP.md)*
