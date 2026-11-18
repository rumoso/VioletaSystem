# ============================================================
#  HTTPS PARA VIOLETASYSTEM (se corre EN EL SERVIDOR)
#
#  Pone un proxy https (Caddy) delante de lo que ya corre, sin tocarlo:
#
#     https://IP/VioletaSystem  ->  Front  (http://127.0.0.1:8089)
#     https://IP/api/...        ->  Back   (http://127.0.0.1:8092)
#     https://IP/uploads/...    ->  Back
#
#  El certificado lo firma una CA propia hecha con mkcert. Las PCs
#  confian en esa CA con instalar-ca-violeta.bat (una sola vez).
#
#  El proxy corre como servicio de Windows ("VioletaHttps"): arranca
#  solo con el servidor. El Front y el Back siguen igual (nodemon).
#
#  Pasa la IP real de cada PC al Back (X-Forwarded-For); el Back solo la
#  cree cuando viene del propio servidor (trust proxy 'loopback').
#
#  Se puede correr varias veces: no duplica nada.
#
#  Uso: doble clic en configurar-https-servidor.bat, o
#    .\configurar-https-servidor.ps1 [-IP 192.168.1.2] [-PuertoFront 8089] [-PuertoBack 8092] [-Opcion 1]
# ============================================================

param(
    [string]$IP = '192.168.1.2',
    [int]$PuertoFront = 8089,
    [int]$PuertoBack = 8092,
    [string]$RutaFront = '/VioletaSystem',
    [string]$Opcion = ''
)

$ErrorActionPreference = 'Stop'

$CARPETA       = 'C:\VioletaHttps'
$CARPETA_CA    = Join-Path $CARPETA 'ca'
$CARPETA_CERTS = Join-Path $CARPETA 'certs'
$CARPETA_LOGS  = Join-Path $CARPETA 'logs'
$CADDY_EXE     = Join-Path $CARPETA 'caddy.exe'
$MKCERT_EXE    = Join-Path $CARPETA 'mkcert.exe'
$CADDYFILE     = Join-Path $CARPETA 'Caddyfile'
$CERT          = Join-Path $CARPETA_CERTS 'violeta.pem'
$CERT_KEY      = Join-Path $CARPETA_CERTS 'violeta-key.pem'
$SERVICIO      = 'VioletaHttps'
$REGLA_FW      = 'VioletaSystem HTTPS (443)'

$CADDY_VERSION  = '2.8.4'
$MKCERT_VERSION = '1.4.4'

$AQUI = Split-Path -Parent $MyInvocation.MyCommand.Path

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# ── Utilidades ──────────────────────────────────────────────

function Escribir-Paso([string]$t)  { Write-Host ''; Write-Host "== $t" -ForegroundColor Cyan }
function Escribir-Ok([string]$t)    { Write-Host "   OK  $t" -ForegroundColor Green }
function Escribir-Aviso([string]$t) { Write-Host "   !!  $t" -ForegroundColor Yellow }
function Escribir-Error([string]$t) { Write-Host "   XX  $t" -ForegroundColor Red }

function Probar-Admin {
    $p = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
    if (-not $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        Escribir-Error 'Hay que correrlo como administrador (usa configurar-https-servidor.bat).'
        exit 1
    }
}

function Puerto-Escuchando([int]$puerto) {
    $c = Get-NetTCPConnection -LocalPort $puerto -State Listen -ErrorAction SilentlyContinue
    return [bool]$c
}

function Proceso-EnPuerto([int]$puerto) {
    $c = Get-NetTCPConnection -LocalPort $puerto -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $c) { return '' }
    try { return (Get-Process -Id $c.OwningProcess).ProcessName } catch { return "PID $($c.OwningProcess)" }
}

function Url-Ruta {
    return '/' + $RutaFront.Trim('/')
}

# ── Pasos ───────────────────────────────────────────────────

function Revisar-Servidor {

    Escribir-Paso 'Revisando el servidor'

    $ips = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | ForEach-Object { $_.IPAddress })
    if ($ips -contains $IP) {
        Escribir-Ok "Este equipo tiene la IP $IP"
    } else {
        Escribir-Aviso "Este equipo NO tiene la IP $IP. IPs encontradas: $($ips -join ', ')"
        $r = Read-Host '   Continuar de todos modos? (s/n)'
        if ($r -ne 's') { exit 1 }
    }

    if (Puerto-Escuchando $PuertoFront) { Escribir-Ok "Front escuchando en el $PuertoFront ($(Proceso-EnPuerto $PuertoFront))" }
    else { Escribir-Aviso "Nada escucha en el $PuertoFront (Front). El https dara error 502 hasta que el Front corra." }

    if (Puerto-Escuchando $PuertoBack) { Escribir-Ok "Back escuchando en el $PuertoBack ($(Proceso-EnPuerto $PuertoBack))" }
    else { Escribir-Aviso "Nada escucha en el $PuertoBack (Back). La API dara error 502 hasta que el Back corra." }

    if (Puerto-Escuchando 443) {
        $quien = Proceso-EnPuerto 443
        if ($quien -ne 'caddy') {
            Escribir-Error "El puerto 443 ya lo usa '$quien'. Hay que liberarlo (IIS, Skype, VMware...) antes de seguir."
            exit 1
        }
        Escribir-Ok 'El 443 ya es del proxy de Violeta (se actualiza).'
    } else {
        Escribir-Ok 'Puerto 443 libre'
    }
}

function Descargar([string]$url, [string]$destino) {
    Write-Host "   Descargando $url"
    Invoke-WebRequest -Uri $url -OutFile $destino -UseBasicParsing
}

function Instalar-Programas {

    Escribir-Paso 'Programas (mkcert y Caddy)'

    New-Item -ItemType Directory -Force $CARPETA, $CARPETA_CA, $CARPETA_CERTS, $CARPETA_LOGS | Out-Null

    # mkcert: si ya esta en esta carpeta o junto al script, se usa ese.
    if (-not (Test-Path $MKCERT_EXE)) {
        $local = Get-ChildItem -Path $AQUI -Filter 'mkcert*.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($local) {
            Copy-Item $local.FullName $MKCERT_EXE
        } else {
            Descargar "https://github.com/FiloSottile/mkcert/releases/download/v$MKCERT_VERSION/mkcert-v$MKCERT_VERSION-windows-amd64.exe" $MKCERT_EXE
        }
    }
    Escribir-Ok "mkcert: $MKCERT_EXE"

    if (-not (Test-Path $CADDY_EXE)) {

        $zip = Get-ChildItem -Path $AQUI -Filter "caddy_*_windows_amd64.zip" -ErrorAction SilentlyContinue | Select-Object -First 1
        $tmp = Join-Path $env:TEMP "caddy_$CADDY_VERSION"
        New-Item -ItemType Directory -Force $tmp | Out-Null

        if ($zip) {
            $zipPath = $zip.FullName
        } else {
            $nombre  = "caddy_${CADDY_VERSION}_windows_amd64.zip"
            $zipPath = Join-Path $tmp $nombre
            $sumas   = Join-Path $tmp 'checksums.txt'
            Descargar "https://github.com/caddyserver/caddy/releases/download/v$CADDY_VERSION/$nombre" $zipPath
            Descargar "https://github.com/caddyserver/caddy/releases/download/v$CADDY_VERSION/caddy_${CADDY_VERSION}_checksums.txt" $sumas

            # Verificar que el zip sea el publicado (SHA-512 de la lista oficial).
            $esperado = (Get-Content $sumas | Where-Object { $_ -match [regex]::Escape($nombre) + '$' } | Select-Object -First 1)
            if (-not $esperado) { Escribir-Error 'No encontre la suma del zip en la lista oficial.'; exit 1 }
            $esperado = ($esperado -split '\s+')[0].ToLower()
            $real = (Get-FileHash -Algorithm SHA512 $zipPath).Hash.ToLower()
            if ($real -ne $esperado) { Escribir-Error 'El zip de Caddy no coincide con la suma oficial. No se instala.'; exit 1 }
            Escribir-Ok 'Zip de Caddy verificado (SHA-512)'
        }

        Expand-Archive -Path $zipPath -DestinationPath $tmp -Force
        Copy-Item (Join-Path $tmp 'caddy.exe') $CADDY_EXE -Force
    }
    Escribir-Ok "Caddy: $CADDY_EXE"
}

function Generar-Certificado {

    Escribir-Paso 'CA y certificado'

    # La CA vive en C:\VioletaHttps\ca (no en el perfil de un usuario).
    $env:CAROOT = $CARPETA_CA

    if (Test-Path (Join-Path $CARPETA_CA 'rootCA.pem')) {
        Escribir-Ok 'La CA ya existe: se reutiliza (las PCs no se tocan).'
    } else {
        Escribir-Ok 'No hay CA: mkcert crea una nueva (dura 10 anios).'
    }

    # mkcert crea la CA si falta y firma el certificado del servidor.
    & $MKCERT_EXE -cert-file $CERT -key-file $CERT_KEY $IP localhost 127.0.0.1 $env:COMPUTERNAME
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $CERT)) { Escribir-Error 'mkcert no pudo generar el certificado.'; exit 1 }
    Escribir-Ok "Certificado para $IP, localhost y $env:COMPUTERNAME"

    # Que el propio servidor (y el servicio, que corre como SYSTEM) confie
    # en la CA. Se usa el almacen del equipo, no el del usuario.
    certutil -addstore -f ROOT (Join-Path $CARPETA_CA 'rootCA.pem') | Out-Null
    if ($LASTEXITCODE -ne 0) { Escribir-Error 'No se pudo instalar la CA en el servidor.'; exit 1 }
    Escribir-Ok 'CA instalada en las raices de confianza del servidor'

    # La carpeta de la CA (con su llave privada) solo para Administradores
    # (S-1-5-32-544) y SYSTEM (S-1-5-18). Por SID: Windows en espanol los
    # nombra distinto.
    icacls $CARPETA_CA /inheritance:r /grant:r '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' | Out-Null
    Escribir-Ok 'Llave de la CA protegida (solo administradores)'

    # Dejar la CA publica junto al instalador de las PCs.
    Copy-Item (Join-Path $CARPETA_CA 'rootCA.pem') (Join-Path $AQUI 'rootCA.pem') -Force
    Escribir-Ok "rootCA.pem copiado a $AQUI (para instalar-ca-violeta.bat en cada PC)"
}

function Escribir-Caddyfile {

    Escribir-Paso 'Configuracion del proxy (Caddyfile)'

    $c  = $CERT     -replace '\\', '/'
    $k  = $CERT_KEY -replace '\\', '/'
    $lg = (Join-Path $CARPETA_LOGS 'caddy.log') -replace '\\', '/'
    $ruta = Url-Ruta

    $contenido = @"
# Generado por configurar-https-servidor.ps1. Se reescribe al volver a correrlo.
{
    admin off
    auto_https disable_redirects
    default_sni $IP
}

https://$IP, https://localhost, https://127.0.0.1, https://$($env:COMPUTERNAME) {

    tls $c $k

    log {
        output file $lg {
            roll_size 10MiB
            roll_keep 5
        }
    }

    redir / $ruta/

    @back path /api/* /uploads/*
    handle @back {
        reverse_proxy 127.0.0.1:$PuertoBack
    }

    handle {
        reverse_proxy 127.0.0.1:$PuertoFront
    }
}
"@

    # Sin BOM: Caddy no lo acepta.
    [IO.File]::WriteAllText($CADDYFILE, $contenido, (New-Object Text.UTF8Encoding($false)))

    & $CADDY_EXE validate --config $CADDYFILE --adapter caddyfile | Out-Null
    if ($LASTEXITCODE -ne 0) {
        & $CADDY_EXE validate --config $CADDYFILE --adapter caddyfile
        Escribir-Error 'El Caddyfile no es valido.'
        exit 1
    }
    Escribir-Ok "Caddyfile valido: $CADDYFILE"
}

function Instalar-Servicio {

    Escribir-Paso "Servicio de Windows '$SERVICIO'"

    # Las rutas no llevan espacios (C:\VioletaHttps), asi no hace falta
    # entrecomillar nada dentro del comando del servicio.
    $bin = "$CADDY_EXE run --config $CADDYFILE --adapter caddyfile"

    $s = Get-Service -Name $SERVICIO -ErrorAction SilentlyContinue
    if ($s) {
        if ($s.Status -ne 'Stopped') { Stop-Service $SERVICIO -Force }
        Set-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\$SERVICIO" -Name ImagePath -Value $bin
        Set-Service -Name $SERVICIO -StartupType Automatic
    } else {
        New-Service -Name $SERVICIO -BinaryPathName $bin -DisplayName 'VioletaSystem HTTPS (Caddy)' `
            -Description 'Proxy https de VioletaSystem: 443 -> Front y Back locales.' -StartupType Automatic | Out-Null
    }

    # Si se cae, que se levante solo.
    sc.exe failure $SERVICIO reset= 86400 actions= restart/5000/restart/5000/restart/30000 | Out-Null

    Start-Service $SERVICIO
    Start-Sleep -Seconds 2
    $s = Get-Service -Name $SERVICIO
    if ($s.Status -eq 'Running') { Escribir-Ok 'Servicio corriendo (arranca solo con Windows)' }
    else { Escribir-Error "El servicio quedo en '$($s.Status)'. Revisa $CARPETA_LOGS"; exit 1 }
}

function Abrir-Firewall {

    Escribir-Paso 'Firewall'

    if (Get-NetFirewallRule -DisplayName $REGLA_FW -ErrorAction SilentlyContinue) {
        Escribir-Ok 'La regla del 443 ya existe'
    } else {
        New-NetFirewallRule -DisplayName $REGLA_FW -Direction Inbound -Protocol TCP -LocalPort 443 -Action Allow -Profile Any | Out-Null
        Escribir-Ok 'Regla de entrada para el 443 creada'
    }
}

function Probar {

    Escribir-Paso 'Prueba'

    $ruta = Url-Ruta
    foreach ($u in @("https://$IP$ruta/", "https://$IP/api/")) {
        try {
            $r = Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 10
            Escribir-Ok "$u -> $($r.StatusCode)"
        } catch {
            $resp = $_.Exception.Response
            if ($resp) {
                # Un 404 de /api/ es normal: el Back contesto.
                $code = [int]$resp.StatusCode
                if ($code -eq 502) { Escribir-Aviso "$u -> 502 (el proxy funciona, pero lo de atras no esta corriendo)" }
                else { Escribir-Ok "$u -> $code (contesto)" }
            } else {
                Escribir-Error "$u -> $($_.Exception.Message)"
            }
        }
    }
}

function Mostrar-Estado {

    Escribir-Paso 'Estado'

    $s = Get-Service -Name $SERVICIO -ErrorAction SilentlyContinue
    if ($s) { Escribir-Ok "Servicio: $($s.Status), inicio $($s.StartType)" } else { Escribir-Aviso 'Servicio no instalado' }

    if (Test-Path $CERT) {
        try {
            $x = New-Object Security.Cryptography.X509Certificates.X509Certificate2($CERT)
            $dias = [int]($x.NotAfter - (Get-Date)).TotalDays
            if ($dias -lt 30) { Escribir-Aviso "Certificado vence el $($x.NotAfter.ToString('yyyy-MM-dd')) (en $dias dias): usa la opcion 3" }
            else { Escribir-Ok "Certificado vence el $($x.NotAfter.ToString('yyyy-MM-dd')) (en $dias dias)" }
        } catch { Escribir-Aviso 'No pude leer la fecha del certificado.' }
    } else { Escribir-Aviso 'No hay certificado' }

    foreach ($p in @(443, $PuertoFront, $PuertoBack)) {
        if (Puerto-Escuchando $p) { Escribir-Ok "Puerto $p escuchando ($(Proceso-EnPuerto $p))" } else { Escribir-Aviso "Puerto $p sin escuchar" }
    }

    Probar
}

function Instalar {
    Revisar-Servidor
    Instalar-Programas
    Generar-Certificado
    Escribir-Caddyfile
    Instalar-Servicio
    Abrir-Firewall
    Probar

    Write-Host ''
    Write-Host '============================================================' -ForegroundColor Green
    Write-Host "  LISTO. Desde una PC con la CA instalada entra a:" -ForegroundColor Green
    Write-Host "     https://$IP$(Url-Ruta)" -ForegroundColor Green
    Write-Host '  En cada PC: copiar esta carpeta (ya trae rootCA.pem) y' -ForegroundColor Green
    Write-Host '  correr instalar-ca-violeta.bat.' -ForegroundColor Green
    Write-Host '  El Front debe compilarse con la version que pide la API al' -ForegroundColor Green
    Write-Host '  mismo origen cuando entra por https (environment.prod.ts).' -ForegroundColor Green
    Write-Host '============================================================' -ForegroundColor Green
}

function Regenerar-Certificado {
    if (-not (Test-Path $MKCERT_EXE)) { Escribir-Error 'Primero usa la opcion 1.'; return }
    Generar-Certificado
    Escribir-Caddyfile
    Restart-Service $SERVICIO
    Escribir-Ok 'Servicio reiniciado con el certificado nuevo'
    Probar
}

function Desinstalar {

    Escribir-Paso 'Quitando el https del servidor'

    $s = Get-Service -Name $SERVICIO -ErrorAction SilentlyContinue
    if ($s) {
        if ($s.Status -ne 'Stopped') { Stop-Service $SERVICIO -Force }
        sc.exe delete $SERVICIO | Out-Null
        Escribir-Ok 'Servicio quitado'
    }

    Get-NetFirewallRule -DisplayName $REGLA_FW -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    Escribir-Ok 'Regla de firewall quitada'

    Escribir-Aviso "La carpeta $CARPETA (con la CA) se deja: si la borras, las PCs tendran que instalar una CA nueva."
    Escribir-Aviso 'El sistema sigue funcionando por http como antes.'
}

# ── Menu ────────────────────────────────────────────────────

Probar-Admin

if (-not $Opcion) {
    Write-Host ''
    Write-Host 'HTTPS DE VIOLETASYSTEM' -ForegroundColor Cyan
    Write-Host "  IP $IP  |  Front 127.0.0.1:$PuertoFront$(Url-Ruta)  |  Back 127.0.0.1:$PuertoBack"
    Write-Host ''
    Write-Host '  1. Instalar / actualizar'
    Write-Host '  2. Ver estado y probar'
    Write-Host '  3. Regenerar certificado (vencio o cambio la IP)'
    Write-Host '  4. Desinstalar'
    Write-Host '  0. Salir'
    $Opcion = Read-Host 'Opcion'
}

switch ($Opcion) {
    '1' { Instalar }
    '2' { Mostrar-Estado }
    '3' { Regenerar-Certificado }
    '4' { Desinstalar }
    default { }
}
