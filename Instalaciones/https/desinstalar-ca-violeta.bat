@echo off
setlocal
REM ============================================================
REM  Quita de esta PC la CA local de VioletaSystem (mkcert).
REM  Usar si la PC deja de ser de la joyeria o si se cambia la CA.
REM  Busca por el nombre que mkcert le pone a la CA ("mkcert").
REM ============================================================

net session >nul 2>&1
if %errorlevel% neq 0 (
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

echo Certificados de mkcert instalados en esta PC:
certutil -store ROOT | findstr /i "mkcert"
echo.

powershell -NoProfile -Command "Get-ChildItem Cert:\LocalMachine\Root | Where-Object { $_.Subject -like '*mkcert*' } | ForEach-Object { Write-Host ('Quitando: ' + $_.Subject); Remove-Item $_.PSPath }"

echo.
echo Listo. Cierra y vuelve a abrir el navegador.
pause
