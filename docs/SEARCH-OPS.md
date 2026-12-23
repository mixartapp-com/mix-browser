# MIX Search: эксплуатация (бэкапы, мониторинг, восстановление)

Сервис: контейнер `mix-search-engine` на beget-vps, данные — bind-mount
`/opt/mix-search/data` → `/app/search-engine/data`. Публичный вход через nginx на
suruuk.ru. Админка: `https://suruuk.ru/admin` (токен из `/opt/mix-search/data/.admin-token`).

## Что автоматизировано (cron.d)

| Расписание | Скрипт | Что делает |
|---|---|---|
| 03:30 ежедневно | `/opt/mix-search/scripts/mix-search-backup.sh` | tar.gz-снимок data → `/opt/mix-search/backups`, хранит 7 последних, лог `backup.log` |
| 04:30 ежедневно | `/opt/mix-search/scripts/mix-search-crawl.sh` | запуск краулинга через admin API, лог `crawl.log` |
| каждые 10 мин | `/opt/mix-search/scripts/mix-search-monitor.sh` | контейнер healthy, локальный и публичный API 200, диск < 90%, индекс не пуст, свежесть краула < 26 ч; лог `monitor.log`, алерт в webhook |

Скрипты лежат в репозитории (`scripts/mix-search-*.sh`), установка описана в шапке каждого.

## Алерты

Опционально: `/opt/mix-search/monitor.env` со строкой `ALERT_WEBHOOK_URL=...` —
POST JSON `{"text": ...}` (совместимо с Telegram-ботом/Slack-вебхуком). Анти-спам:
одинаковый алерт не чаще раза в час. Без вебхука всё пишется в `monitor.log`.

## Восстановление из бэкапа

```bash
docker stop mix-search-engine
cp -a /opt/mix-search/data /root/mix-search-data-before-restore
rm -rf /opt/mix-search/data && mkdir -p /opt/mix-search/data
tar xzf /opt/mix-search/backups/mix-search-data-<TS>.tar.gz -C /opt/mix-search
docker start mix-search-engine
curl -s http://127.0.0.1:3456/api/stats | head -c 200
```

Индекс восстанавливаемый: если бэкап попал на момент записи (краулер работал),
можно очистить `index.json`/`fts-index.db*` и пересобрать краулингом
(`/opt/mix-search/scripts/mix-search-crawl.sh`). Пользовательская аналитика и
очередь краула при этом сохранятся.

## Ручные проверки

- Здоровье: `curl -s http://127.0.0.1:3456/api/search/health`
- Статистика/аптайм/память: `curl -s http://127.0.0.1:3456/api/stats`
- Админка: `https://suruuk.ru/admin` (карточки, управление краулером, аналитика)
