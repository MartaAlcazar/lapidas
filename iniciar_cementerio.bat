@echo off
title El Cementerio de la Fiesta - Servidor Local
cd /d "%~dp0"
echo Iniciando el servidor del Taller de Lapidas...
echo.
start "" "http://localhost:8080/cementerio"
python server.py 8080
pause
