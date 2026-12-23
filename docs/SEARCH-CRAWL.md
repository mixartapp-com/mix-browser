# MIX Search: краулер и рост индекса

Индекс живёт в `search-engine/data/` (на проде — bind-mount `/opt/mix-search/data`).
Сиды: `search-engine/seeds.txt` (один URL на строку). Краулер уважает robots.txt,
SSRF-гард (приватные хосты запрещены без `MIX_ALLOW_PRIVATE_CRAWL=1`), лимиты:
глубина, ≤50 страниц/домен за запуск, ≤500 страниц за запуск (`MAX_CRAWL_PAGES` в
`search-engine/config.js`, все лимиты — на один запуск, не накопительно).

## Запуск

- Внутри серверного процесса (рекомендуется на проде): admin API
  `POST /api/crawl/start` с токеном из `data/.admin-token` (Bearer), тело
  `{"maxDepth":2}`. Краулер работает асинхронно; прогресс — `/api/stats`
  (поля `pages`, `terms`, `queue`) и лог `[CRAWL]` в `docker logs`.
- Отдельным процессом (локально/отладка): `node search-engine/crawler.js`
  (env: `MIX_CRAWL_MAX_PAGES`, `MIX_CRAWL_DEPTH`, `MIX_CRAWL_DELAY_MS`).
  Не гонять одновременно с серверным процессом по одному файлу индекса.

## Расписание на проде (beget-vps)

`scripts/mix-search-crawl.sh` — ежедневный старт в 04:30 через cron.d;
результат пишется в `/opt/mix-search/crawl.log`. Установка — в шапке скрипта.
