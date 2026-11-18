@echo off
setlocal
REM ============================================================
REM  Configura el https de VioletaSystem EN EL SERVIDOR.
REM  Doble clic: pide administrador y abre el menu de
REM  configurar-https-servidor.ps1 (en esta misma carpeta).
REM ============================================================

net session >nul 2>&1
if %errorlevel% neq 0 (
    echo Pidiendo permisos de administrador...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0configurar-https-servidor.ps1" %*
pause
