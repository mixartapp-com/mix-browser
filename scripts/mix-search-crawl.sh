#!/bin/bash
# Ежедневный запуск краулинга MIX Search через admin API (внутри серверного процесса,
# без гонок за файлом индекса). Ставится на сервере:
#   cp scripts/mix-search-crawl.sh /opt/mix-search/scripts/
#   chmod +x /opt/mix-search/scripts/mix-search-crawl.sh
#   echo '30 4 * * * root /opt/mix-search/scripts/mix-search-crawl.sh' > /etc/cron.d/mix-search-crawl
set -u
TOKEN_FILE=/opt/mix-search/data/.admin-token
LOG=/opt/mix-search/crawl.log
TS=$(date '+%Y-%m-%d %H:%M:%S')
if [ ! -f "$TOKEN_FILE" ]; then
  echo "$TS no admin token at $TOKEN_FILE" >> "$LOG"
  exit 1
fi
TOK=$(cat "$TOKEN_FILE")
RESP=$(curl -s -m 20 -X POST -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" -d '{"maxDepth":2}' http://127.0.0.1:3456/api/crawl/start)
echo "$TS $RESP" >> "$LOG"
