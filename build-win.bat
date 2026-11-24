@echo off
cd /d "%~dp0.."
node node_modules\.bin\electron-builder --win
exit %errorlevel%