#!/bin/bash
# Мониторинг MIX Search: контейнер, локальный и публичный API, диск, свежесть краула.
# Установка на сервере:
#   cp scripts/mix-search-monitor.sh /opt/mix-search/scripts/ && chmod +x /opt/mix-search/scripts/mix-search-monitor.sh
#   echo '*/10 * * * * root /opt/mix-search/scripts/mix-search-monitor.sh' > /etc/cron.d/mix-search-monitor
# Опциональные алерты: /opt/mix-search/monitor.env со строкой
#   ALERT_WEBHOOK_URL=https://...   (POST JSON {"text": ...} — Telegram/Slack-совместимо)
set -u
LOG=/opt/mix-search/monitor.log
STATE=/opt/mix-search/monitor.state
[ -f /opt/mix-search/monitor.env ] && . /opt/mix-search/monitor.env
TS=$(date '+%F %T')
FAILS=()

# 1) Контейнер запущен и healthy
STATUS=$(docker inspect -f '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}' mix-search-engine 2>/dev/null || echo "missing")
case "$STATUS" in
  "running healthy") ;;
  *) FAILS+=("container: $STATUS") ;;
esac

# 2) Локальный API
CODE=$(curl -s -o /dev/null -w '%{http_code}' -m 10 http://127.0.0.1:3456/api/stats || echo 000)
[ "$CODE" = "200" ] || FAILS+=("local-api: $CODE")

# 3) Публичный сайт
CODE=$(curl -s -o /dev/null -w '%{http_code}' -m 20 https://suruuk.ru/ || echo 000)
[ "$CODE" = "200" ] || FAILS+=("public-site: $CODE")

# 4) Диск: алерт при использовании >= 90%
USE=$(df -P / | awk 'NR==2 {gsub(/%/,"",$5); print $5}')
[ "${USE:-0}" -ge 90 ] && FAILS+=("disk: ${USE}%")

# 5) Индекс не пуст и краулер не молчит дольше суток
PAGES=$(curl -s -m 10 http://127.0.0.1:3456/api/stats | sed -n 's/.*"pages":\([0-9]*\).*/\1/p')
[ "${PAGES:-0}" -ge 1 ] || FAILS+=("index: empty")
if [ -f /opt/mix-search/crawl.log ]; then
  AGE=$(( $(date +%s) - $(stat -c %Y /opt/mix-search/crawl.log) ))
  [ "$AGE" -gt 93600 ] && FAILS+=("crawl: stale $((AGE / 3600))h")
fi

if [ ${#FAILS[@]} -eq 0 ]; then
  echo "$TS OK pages=${PAGES:-?} disk=${USE:-?}%" >> "$LOG"
  echo ok > "$STATE"
else
  MSG="MIX Search alert: ${FAILS[*]}"
  echo "$TS FAIL $MSG" >> "$LOG"
  # Алерт не чаще раза в час на одинаковую ошибку (анти-спам).
  PREV=$(cat "$STATE" 2>/dev/null || echo "")
  if [ "$PREV" != "fail:$MSG:$(date +%H)" ] && [ -n "${ALERT_WEBHOOK_URL:-}" ]; then
    curl -s -m 15 -X POST -H 'Content-Type: application/json' \
      -d "{\"text\":\"$MSG\"}" "$ALERT_WEBHOOK_URL" >/dev/null 2>&1 || true
    echo "fail:$MSG:$(date +%H)" > "$STATE"
  fi
  exit 1
fi
