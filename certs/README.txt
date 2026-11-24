# Каталог сертификатов для nginx (подключен в docker-compose как /etc/nginx/ssl)
#
# Вариант 1 (Let's Encrypt, максимальная безопасность — рекомендуется):
#   certbot certonly --standalone --register-unsafely-without-email \
#     --agree-tos -d mix.example.com \
#     --cert-name mix -d mix.example.com,www.mix.example.com ...
#   → обычно: ~/.acme.sh/fullchain.pem + ~/.acme.sh/key.pem (или /etc/letsencrypt/live/mix/fullchain.pem)
#   Скопируйте: cert.pem (fullchain.pem), key.pem (privkey.pem)
#
# Вариант 2 (самоподписанный — для теста):
#   node search-engine/https-cert.js → search-engine/certs/cert.pem, key.pem
#
# Файлы: fullchain.pem → cert.pem, privkey.pem → key.pem
