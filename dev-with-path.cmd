@echo off
set PATH=C:\Program Files\nodejs;%PATH%
set PORT=3030
cd /d "%~dp0"
npm run dev
