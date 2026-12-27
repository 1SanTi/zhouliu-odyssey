@echo off
setlocal
cd /d "%~dp0"
node.exe art\preview.mjs --lan
if errorlevel 1 pause
