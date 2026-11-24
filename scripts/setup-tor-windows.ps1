# Настройка Tor для MIX Browser на Windows
# Запускать в PowerShell от имени администратора (опционально)

$torProxy = "127.0.0.1:9150" # Tor Browser Bundle по умолчанию

Write-Host "========================================" -ForegroundColor Cyan
Write-Host " MIX Browser — настройка Tor (Windows)" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

Write-Host "`n1. Скачайте и установите Tor Browser с https://www.torproject.org/download/`n" -ForegroundColor Yellow
Write-Host "2. Запустите Tor Browser и дождитесь подключения к сети Tor." -ForegroundColor Yellow
Write-Host "3. Tor Browser открывает локальный SOCKS5-прокси на 127.0.0.1:9150." -ForegroundColor Yellow
Write-Host "4. В настройках MIX Browser укажите прокси: 127.0.0.1:9150 и включите Tor-шифрование.`n" -ForegroundColor Yellow

# Проверка доступности порта
$port = 9150
$client = New-Object System.Net.Sockets.TcpClient
$connectTask = $client.ConnectAsync("127.0.0.1", $port)
$wait = $connectTask.Wait(2000)
if ($wait) {
    Write-Host "Порт $port доступен — Tor, вероятно, запущен." -ForegroundColor Green
    $client.Close()
} else {
    Write-Host "Порт $port не отвечает. Убедитесь, что Tor Browser запущен." -ForegroundColor Red
}
