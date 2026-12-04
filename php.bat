@echo off
title Enterprise Dev Server
cd /d "%~dp0"

echo Starting Laravel Backend (PHP 8.5) and Vite Frontend...

start "Laravel Backend" "D:\server\php\php.exe" artisan serve --port=8000
start "Vite Frontend" cmd /k "npm run dev"

echo.
echo Both servers are running:
echo - Laravel: http://localhost:8000
echo - Vite:    http://localhost:5173
echo.
