@echo off
setlocal
REM ============================================================
REM  Instala la CA local de VioletaSystem (mkcert) en esta PC.
REM
REM  Con esto el navegador confia en https://192.168.1.2 (candado
REM  verde) y deja usar la camara para el checador y el login por
REM  rostro.
REM
REM  USO:
REM    1. Copiar esta carpeta a la PC (USB o carpeta compartida) con
REM       el archivo rootCA.pem o rootCA.crt del servidor a un lado
REM       de este .bat.
REM    2. Doble clic en este .bat. Pide permisos de administrador.
REM    3. Cerrar y volver a abrir el navegador.
REM
REM  NUNCA copiar rootCA-key.pem: esa llave se queda en el servidor.
REM  Se puede correr de nuevo sin problema (no duplica nada).
REM ============================================================

REM -- Pedir administrador si no lo somos --
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo Pidiendo permisos de administrador...
    powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b
)

REM -- Buscar el certificado junto al .bat --
set "CERT=%~dp0rootCA.crt"
if not exist "%CERT%" set "CERT=%~dp0rootCA.pem"
if not exist "%CERT%" (
    echo.
    echo [ERROR] No encontre rootCA.crt ni rootCA.pem en:
    echo         %~dp0
    echo         Copia el archivo del servidor a esta carpeta y vuelve a intentar.
    echo.
    pause
    exit /b 1
)

REM -- Llave privada por error en la carpeta: no se instala nada --
if exist "%~dp0rootCA-key.pem" (
    echo.
    echo [ALTO] En esta carpeta esta rootCA-key.pem, la llave privada de la CA.
    echo        Esa llave NO debe salir del servidor. Borrala de esta USB/carpeta
    echo        y vuelve a correr el instalador.
    echo.
    pause
    exit /b 1
)

echo.
echo Instalando la CA de VioletaSystem desde:
echo   %CERT%
echo.

REM -- Almacen "Entidades de certificacion raiz de confianza" del equipo --
REM    (lo usan Chrome y Edge)
certutil -addstore -f "ROOT" "%CERT%"
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] No se pudo instalar el certificado.
    pause
    exit /b 1
)

REM -- Firefox: que tome las CAs de Windows --
reg add "HKLM\SOFTWARE\Policies\Mozilla\Firefox\Certificates" /v ImportEnterpriseRoots /t REG_DWORD /d 1 /f >nul 2>&1

echo.
echo ============================================================
echo  LISTO. Cierra y vuelve a abrir el navegador y entra a:
echo     https://192.168.1.2
echo  Debe verse el candado, sin aviso de sitio no seguro.
echo ============================================================
echo.
pause
exit /b 0
