# Instala o actualiza Gancho. Se puede correr las veces que haga falta:
# nunca toca data\ ni un .env existente.
#
# Este archivo va SIN tildes: PowerShell 5.1 lee mal los .ps1 en UTF-8 sin BOM.
param(
  [string]$Carpeta,
  [string]$Negocio,
  [string]$Dueno,
  [string]$ClaveSoporte,
  [string]$Backup,
  [ValidateSet('', 's', 'n')][string]$Demo,
  [ValidateSet('', 's', 'n')][string]$Red,
  [switch]$SinPreguntas,   # usa los valores por defecto en lo que no se indique
  [switch]$SinAbrir,       # no crea el icono ni abre el sistema
  [switch]$DesdeExe,       # lo usa Instalar-Gancho.exe: archivos ya copiados, datos en variables GANCHO_*
  [switch]$DesdeApp        # lo usa el boton Actualizar: sin preguntas, y al final reinicia Gancho
)

$ZIP = 'https://github.com/Toledost/gancho/archive/refs/heads/main.zip'

function Read-Dato($texto, $valor, $defecto) {
  if ($valor) { return $valor }
  if ($SinPreguntas) { return $defecto }
  $sufijo = if ($defecto) { " [$defecto]" } else { '' }
  $r = (Read-Host "$texto$sufijo").Trim()
  if ($r) { $r } else { $defecto }
}

function Read-SiNo($texto, $valor, $defecto) {
  do { $r = (Read-Dato "$texto (s/n)" $valor $defecto).ToLower() } until ($r -in 's', 'n')
  $r -eq 's'
}

function Read-Clave {
  if ($ClaveSoporte) { $clave = $ClaveSoporte }
  elseif ($SinPreguntas) { return 'cambiar-esto' }   # el sistema obliga a cambiarla al entrar
  while ($true) {
    if ($clave) {
      $bytes = [Text.Encoding]::UTF8.GetByteCount($clave)
      if ($clave.Length -ge 8 -and $bytes -le 72) { return $clave }
      if ($ClaveSoporte) { throw 'La clave de soporte debe tener entre 8 y 72 caracteres.' }
      Write-Host 'Tiene que tener entre 8 y 72 caracteres.' -ForegroundColor Yellow
    }
    $segura = Read-Host 'Clave de soporte (tuya, minimo 8 caracteres)' -AsSecureString
    $clave = (New-Object Net.NetworkCredential('', $segura)).Password
    $otra = Read-Host 'Repetila' -AsSecureString
    if ($clave -cne (New-Object Net.NetworkCredential('', $otra)).Password) {
      Write-Host 'No coinciden.' -ForegroundColor Yellow
      $clave = $null
    }
  }
}

function Read-Carpeta {
  while ($true) {
    $r = (Read-Dato 'Carpeta de instalacion (Enter para usar la sugerida)' $Carpeta 'C:\gancho').Trim('"')
    # Una ruta completa, y nunca la raiz de un disco.
    if ($r -match '^[A-Za-z]:\\[^\\]') { return [IO.Path]::GetFullPath($r).TrimEnd('\') }
    if ($Carpeta -or $SinPreguntas) { throw "La carpeta tiene que ser una ruta completa, como C:\gancho. Llego: $r" }
    Write-Host 'Tiene que ser una ruta completa, como C:\gancho.' -ForegroundColor Yellow
  }
}

function Test-Node {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) { return $false }
  [int]((& $node.Source -p 'process.versions.node.split(''.'')[0]')) -ge 22
}

# El .exe trae su propio Node en la carpeta de Gancho: va primero que el de Windows.
function Use-NodePropio($destino) {
  if (Test-Path "$destino\node\node.exe") { $env:Path = "$destino\node;$env:Path" }
}

function Install-Node {
  if (Test-Node) { return }
  Write-Host "`nInstalando Node.js 22 (Windows puede pedir permiso)..." -ForegroundColor Cyan
  if (Get-Command winget -ErrorAction SilentlyContinue) {
    winget install --id OpenJS.NodeJS.22 -e --silent --accept-source-agreements --accept-package-agreements | Out-Host
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  }
  if (-not (Test-Node)) {
    throw 'No se pudo instalar Node.js. Instalalo desde https://nodejs.org (version 22) y volve a correr esto.'
  }
}

function Invoke-Paso($texto, [scriptblock]$paso) {
  Write-Host "`n$texto" -ForegroundColor Cyan
  & $paso | Out-Host
  if ($LASTEXITCODE -ne 0) { throw "Fallo este paso: $texto" }
}

function Copy-Codigo($destino) {
  $temporal = $null
  try {
    if ($PSScriptRoot -and (Test-Path "$PSScriptRoot\backend\src\server.js")) {
      $origen = $PSScriptRoot
    } else {
      Write-Host "`nDescargando Gancho..." -ForegroundColor Cyan
      $temporal = Join-Path $env:TEMP "gancho-$([guid]::NewGuid())"
      New-Item -ItemType Directory $temporal | Out-Null
      [Net.ServicePointManager]::SecurityProtocol = 'Tls12'
      Invoke-WebRequest $ZIP -OutFile "$temporal\gancho.zip" -UseBasicParsing
      Expand-Archive "$temporal\gancho.zip" $temporal
      $origen = "$temporal\gancho-main"
      if (-not (Test-Path "$origen\backend\src\server.js")) { throw 'La descarga llego incompleta. Proba de nuevo.' }
    }
    if ($origen.TrimEnd('\') -ieq $destino) { return }
    # /MIR borra el codigo viejo que ya no existe; lo excluido queda intacto.
    robocopy $origen $destino /MIR /XD data node_modules node dist .git /XF .env /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "No se pudieron copiar los archivos a $destino" }
  } finally {
    if ($temporal) { Remove-Item $temporal -Recurse -Force -ErrorAction SilentlyContinue }
  }
}

function New-Configuracion($destino) {
  Write-Host "`nDatos iniciales (Enter acepta lo que esta entre corchetes)" -ForegroundColor Cyan
  $c = @{}
  if (Test-Path data\carniceria.db) {
    Write-Host 'Ya hay una base con datos: se conservan sus nombres y claves.'
  } else {
    $c.negocio = Read-Dato 'Nombre de la carniceria' $Negocio ''
    $c.dueno = Read-Dato 'Nombre del dueno' $Dueno ''
    $c.clave = Read-Clave
  }
  $c += @{
    backup  = Read-Dato 'Carpeta extra para copias de seguridad, ej. E:\backups (vacio = ninguna)' $Backup ''
    red     = Read-SiNo 'Se va a usar tambien desde otra PC o celular de la red?' $Red 'n'
    demo    = Read-SiNo 'Arrancar con datos de demostracion?' $Demo 'n'
  }
  if ($c.backup -match "[\r\n']") { throw 'La carpeta de backup tiene caracteres no validos.' }
  $lineas = @(
    '# Creado por el instalador. Que hace cada opcion: ver .env.example'
    "HOST=$(if ($c.red) { '0.0.0.0' } else { '127.0.0.1' })"
    'PORT=3000'
    "DEMO=$(if ($c.demo) { 'true' } else { 'false' })"
    "BACKUP_DIR_EXTRA='$($c.backup)'"
  )
  # La clave no se escribe en el .env: solo se usa ahora, para crear las bases.
  $env:SOPORTE_USUARIO = 'soporte'
  $env:SOPORTE_PASSWORD = $c.clave
  $env:NOMBRE_NEGOCIO = $c.negocio
  $env:NOMBRE_DUENO = $c.dueno
  try {
    foreach ($modo in 'false', 'true') {
      $env:DEMO = $modo
      Invoke-Paso "Creando la base $(if ($modo -eq 'true') { 'de demostracion' } else { 'real' })..." {
        node backend\src\db\crear.js
      }
    }
  } finally {
    Remove-Item Env:SOPORTE_USUARIO, Env:SOPORTE_PASSWORD, Env:NOMBRE_NEGOCIO, Env:NOMBRE_DUENO, Env:DEMO -ErrorAction SilentlyContinue
  }
  # El .env va al final: si algo fallo antes, la proxima corrida vuelve a preguntar.
  [IO.File]::WriteAllLines("$destino\.env", [string[]]$lineas)

  if ($c.red -and -not $SinAbrir) {
    Write-Host "`nHabilitando el acceso desde la red (Windows va a pedir permiso)..." -ForegroundColor Cyan
    $regla = "New-NetFirewallRule -DisplayName Gancho -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3000 -Profile Private -Program '$((Get-Command node).Source)'"
    try {
      Start-Process powershell -Verb RunAs -WindowStyle Hidden -Wait -ArgumentList '-NoProfile', '-Command', $regla
    } catch {
      Write-Host 'No se habilito. Si despues no entra desde otra PC, permiti Node.js en el Firewall.' -ForegroundColor Yellow
    }
  }
}

function Get-RutaAcceso($lugar, $nombre) { "$([Environment]::GetFolderPath($lugar))\$nombre.lnk" }

function New-Acceso($lugar, $nombre, $programa, $opciones) {
  $acceso = (New-Object -ComObject WScript.Shell).CreateShortcut((Get-RutaAcceso $lugar $nombre))
  $acceso.TargetPath = $programa
  $acceso.Arguments = $opciones
  $acceso.WorkingDirectory = Split-Path $programa
  $acceso.IconLocation = "$(Split-Path $programa)\gancho.ico"
  $acceso.WindowStyle = if ($opciones) { 7 } else { 1 }   # 7 = minimizada
  $acceso.Save()
}

# Vuelve a abrir Gancho sin navegador: la pagina que pidio actualizar se recarga sola.
function Restart-Gancho {
  if ((Get-Content "$Carpeta\.env" -Raw) -match '(?m)^DEMO=true') {
    Start-Process "$Carpeta\iniciar.bat" '--sin-navegador' -WorkingDirectory $Carpeta
  } else {
    Start-Process node 'backend\src\lanzar.js --sin-navegador' -WorkingDirectory $Carpeta -WindowStyle Hidden
  }
}

# Pone al dia los accesos de versiones anteriores, solo si apuntan a esta instalacion.
function Update-Accesos($destino) {
  $shell = New-Object -ComObject WScript.Shell
  foreach ($lugar in 'Desktop', 'Startup') {
    $ruta = Get-RutaAcceso $lugar 'Gancho'
    if (Test-Path $ruta) {
      $acceso = $shell.CreateShortcut($ruta)
      if ($acceso.TargetPath -ieq "$destino\iniciar.bat") {
        $acceso.IconLocation = "$destino\gancho.ico"
        $acceso.Save()
      }
    }
  }
  # Hasta la 0.2.4 se creaba "Detener Gancho". Confundia, y no hace falta en el uso diario.
  $ruta = Get-RutaAcceso Desktop 'Detener Gancho'
  if ((Test-Path $ruta) -and $shell.CreateShortcut($ruta).TargetPath -ieq "$destino\detener.bat") { Remove-Item $ruta }
}

# Para que aparezca en Configuracion > Aplicaciones.
function Register-Desinstalador($destino) {
  $clave = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Gancho'
  New-Item $clave -Force | Out-Null
  $datos = @{
    DisplayName = 'Gancho'; Publisher = 'toledo.st'; InstallLocation = $destino
    DisplayIcon = "$destino\gancho.ico"; UninstallString = "`"$destino\desinstalar.bat`""
  }
  foreach ($d in $datos.GetEnumerator()) { Set-ItemProperty $clave $d.Key $d.Value }
  foreach ($d in 'NoModify', 'NoRepair') { Set-ItemProperty $clave $d 1 -Type DWord }
}

function Install-Gancho {
  Write-Host "`n=== Instalador de Gancho ===" -ForegroundColor Cyan
  $destino = Read-Carpeta

  # La copia espeja la carpeta: jamas hacerlo sobre una que tenga otra cosa.
  $esGancho = Test-Path "$destino\backend\src\server.js"
  if (-not $esGancho -and (Test-Path $destino) -and (Get-ChildItem $destino -Force | Select-Object -First 1)) {
    throw "$destino ya existe y tiene otras cosas. Elegi una carpeta nueva."
  }
  Use-NodePropio $destino
  if ((Test-Path "$destino\backend\src\lanzar.js") -and (Test-Path "$destino\data\gancho.json") -and (Test-Node)) {
    Push-Location $destino
    try { node backend\src\lanzar.js --detener | Out-Host } finally { Pop-Location }
  }
  $puerto = 3000
  if ((Test-Path "$destino\.env") -and (Get-Content "$destino\.env" -Raw) -match '(?m)^PORT=(\d+)') { $puerto = [int]$Matches[1] }
  if ($esGancho -and -not $DesdeExe -and (Get-NetTCPConnection -LocalPort $puerto -State Listen -ErrorAction SilentlyContinue)) {
    throw "El puerto $puerto esta en uso. Si Gancho esta abierto, cerralo y volve a correr esto."
  }

  if (-not $DesdeExe) { Install-Node }
  Copy-Codigo $destino
  Push-Location $destino
  try {
    if (-not $DesdeExe) {
      Invoke-Paso 'Instalando componentes (puede tardar unos minutos)...' { npm.cmd install --no-fund --no-audit }
      Invoke-Paso 'Preparando la interfaz...' { npm.cmd run build }
    }
    if (Test-Path .env) { Write-Host "`nSe conservan los datos y la configuracion existentes." }
    else { New-Configuracion $destino }
  } finally {
    Pop-Location
  }

  Write-Host "`nListo: Gancho quedo en $destino" -ForegroundColor Green
  Update-Accesos $destino
  if ($SinAbrir) { return }
  New-Acceso Desktop 'Gancho' "$destino\iniciar.bat" ''
  New-Acceso Startup 'Gancho' "$destino\iniciar.bat" '--inicio'   # arranca con Windows
  Write-Host 'Se abre con el icono "Gancho" del escritorio, y arranca solo con Windows. PIN inicial del dueno: 0000 (pide cambiarlo).'
  Register-Desinstalador $destino
  if (-not $DesdeExe) { Start-Process "$destino\iniciar.bat" -WorkingDirectory $destino }
}

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # sin esto la descarga es lentisima en PowerShell 5.1
if ($DesdeApp) { $SinPreguntas = $SinAbrir = $true }
if ($DesdeExe) {
  $SinPreguntas = $true
  $Negocio, $Dueno, $ClaveSoporte, $Backup = $env:GANCHO_NEGOCIO, $env:GANCHO_DUENO, $env:GANCHO_CLAVE, $env:GANCHO_BACKUP
}
try {
  Install-Gancho
} catch {
  Write-Host "`nNo se pudo completar: $($_.Exception.Message)" -ForegroundColor Red
  if (-not $DesdeApp) { exit 1 }
}
if ($DesdeApp) {
  # Aunque haya fallado: la carniceria no puede quedarse sin sistema.
  Restart-Gancho
  # rd y no Remove-Item: PowerShell 5.1 se enreda con los enlaces de node_modules.
  $temporal = Split-Path $PSScriptRoot
  if ((Split-Path $temporal -Leaf) -eq 'gancho-actualizacion') { cmd /c rd /s /q $temporal }
}
