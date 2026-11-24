@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo ========================================
echo  MIX Browser — установка (Windows)
echo  Версия: 1.2.0
echo ========================================

echo [1/5] Проверка Node.js...
node --version >nul 2>&1
if errorlevel 1 (
    echo ОШИБКА: Node.js не установлен. Скачайте с https://nodejs.org/
    pause
    exit /b 1
)

echo [2/5] Установка зависимостей...
npm install
if errorlevel 1 (
    echo ОШИБКА: не удалось установить зависимости
    pause
    exit /b 1
)

echo [3/5] Инициализация поискового индекса...
node search-engine/init-index.js
if errorlevel 1 (
    echo ПРЕДУПРЕЖДЕНИЕ: не удалось инициализировать индекс, поиск может работать не полностью
)

echo [4/5] Запуск браузера в режиме разработки...
npx electron .
if errorlevel 1 exit /b 1

echo [5/5] Готово.
echo Для сборки установщика выполните: npm run dist:win
pause