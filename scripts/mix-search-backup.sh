#!/bin/bash
# Ежедневный бэкап данных MIX Search (индекс, FTS, аналитика, конфиг).
# Установка на сервере:
#   mkdir -p /opt/mix-search/backups
#   cp scripts/mix-search-backup.sh /opt/mix-search/scripts/ && chmod +x /opt/mix-search/scripts/mix-search-backup.sh
#   echo '30 3 * * * root /opt/mix-search/scripts/mix-search-backup.sh' > /etc/cron.d/mix-search-backup
# Хранит последние 7 архивов. Индекс восстанавливаемый: при сбое копии
# пересобирается краулером, поэтому не останавливаем сервис на время бэкапа.
set -u
DATA=/opt/mix-search/data
DEST=/opt/mix-search/backups
LOG=/opt/mix-search/backup.log
KEEP=7
TS=$(date +%Y%m%d-%H%M%S)
mkdir -p "$DEST"
FILE="$DEST/mix-search-data-$TS.tar.gz"
# Код 1 у tar = «файл изменился во время чтения» (сервис пишет) — это не фатально.
tar czf "$FILE" -C "$(dirname "$DATA")" "$(basename "$DATA")" 2>/dev/null
RC=$?
if [ -s "$FILE" ]; then
  echo "$(date '+%F %T') backup ok: $FILE ($(du -h "$FILE" | cut -f1)) rc=$RC" >> "$LOG"
else
  echo "$(date '+%F %T') backup FAILED rc=$RC" >> "$LOG"
  exit 1
fi
ls -1t "$DEST"/mix-search-data-*.tar.gz 2>/dev/null | tail -n +$((KEEP + 1)) | xargs -r rm -f
