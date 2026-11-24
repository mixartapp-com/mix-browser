@echo off
cd /d d:\Projects\Devs\mix
node node_modules\.bin\electron-builder --win
exit %errorlevel%