; Arma Instalar-Gancho.exe. No compilarlo a mano: usar "npm run exe" (ver armar-exe.js).
; Este asistente solo copia los archivos y junta los datos. La configuracion la hace
; instalar.ps1 -DesdeExe, el mismo que se usa con el ZIP.
#ifndef Version
  #error Usar "npm run exe"
#endif

[Setup]
AppId=Gancho
AppName=Gancho
AppVersion={#Version}
AppPublisher=toledo.st
DefaultDirName=C:\gancho
DisableDirPage=no
DisableProgramGroupPage=yes
DirExistsWarning=no
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
MinVersion=10.0
; Se desinstala con desinstalar.bat, que conserva las ventas y los backups.
Uninstallable=no
OutputDir={#Salida}
OutputBaseFilename=Instalar-Gancho
SetupIconFile={#Origen}\gancho.ico
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
VersionInfoVersion={#Version}
VersionInfoProductName=Gancho

[Languages]
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[InstallDelete]
; Lo de una version anterior que ya no exista. Nunca data ni .env.
Type: filesandordirs; Name: "{app}\backend\src"
Type: filesandordirs; Name: "{app}\frontend\dist"

[Files]
Source: "{#Origen}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Run]
Filename: "{app}\iniciar.bat"; WorkingDir: "{app}"; Description: "Abrir Gancho"; Flags: postinstall shellexec nowait skipifsilent

[Code]
var
  Negocio, Clave, Backup: TInputQueryWizardPage;
  Opciones: TInputOptionWizardPage;
  Fallo: Boolean;

function SetEnvironmentVariable(Nombre, Valor: String): Boolean;
  external 'SetEnvironmentVariableW@kernel32.dll stdcall';

procedure InitializeWizard;
begin
  Negocio := CreateInputQueryPage(wpSelectDir, 'La carnicería', 'Se puede cambiar después.', '');
  Negocio.Add('Nombre de la carnicería:', False);
  Negocio.Add('Nombre del dueño:', False);
  Clave := CreateInputQueryPage(Negocio.ID, 'Clave de soporte',
    'Es para quien da soporte técnico, no para el uso diario.',
    'Mínimo 8 caracteres. Anotala: si se pierde, no se puede recuperar.');
  Clave.Add('Clave:', True);
  Clave.Add('Repetila:', True);
  Backup := CreateInputQueryPage(Clave.ID, 'Copias de seguridad',
    'Se hacen solas todos los días en esta PC.',
    'Conviene guardar otra copia en un pendrive o en una carpeta de Drive u OneDrive, por si se rompe el disco. ' +
    'Si todavía no tenés dónde, dejalo vacío.');
  Backup.Add('Carpeta para la segunda copia, por ejemplo E:\backups (opcional):', False);
  Opciones := CreateInputOptionPage(Backup.ID, 'Cómo empezar', 'Últimas opciones.', '', False, False);
  Opciones.Add('Empezar con datos de demostración, para practicar');
  Opciones.Add('Usarlo también desde otra PC o celular de la misma red');

  { Sin asistente: /VERYSILENT /DIR=... /NEGOCIO=... /DUENO=... /CLAVE=... /BACKUP=... /DEMO=1 /RED=1 }
  Negocio.Values[0] := ExpandConstant('{param:NEGOCIO}');
  Negocio.Values[1] := ExpandConstant('{param:DUENO}');
  Clave.Values[0] := ExpandConstant('{param:CLAVE}');
  Clave.Values[1] := Clave.Values[0];
  Backup.Values[0] := ExpandConstant('{param:BACKUP}');
  Opciones.Values[0] := ExpandConstant('{param:DEMO|0}') = '1';
  Opciones.Values[1] := ExpandConstant('{param:RED|0}') = '1';
end;

function EsGancho: Boolean;
begin
  Result := FileExists(WizardDirValue + '\backend\src\server.js');
end;

{ Con configuracion existente es una actualizacion: no se pregunta nada. }
function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := ((PageID = Negocio.ID) or (PageID = Clave.ID) or (PageID = Backup.ID) or (PageID = Opciones.ID))
    and FileExists(WizardDirValue + '\.env');
end;

function CarpetaVacia(Carpeta: String): Boolean;
var
  F: TFindRec;
begin
  Result := True;
  if FindFirst(Carpeta + '\*', F) then
  try
    repeat
      if (F.Name <> '.') and (F.Name <> '..') then Result := False;
    until not Result or not FindNext(F);
  finally
    FindClose(F);
  end;
end;

function VersionInstalada: String;
var
  Texto: AnsiString;
  T: String;
  I: Integer;
begin
  Result := '';
  if not LoadStringFromFile(WizardDirValue + '\package.json', Texto) then Exit;
  T := String(Texto);
  I := Pos('"version": "', T);
  if I = 0 then Exit;
  Delete(T, 1, I + 11);
  Result := Copy(T, 1, Pos('"', T) - 1);
end;

function ProblemaDeCarpeta: String;
var
  Instalada, Nueva: Int64;
begin
  Result := '';
  if DirExists(WizardDirValue + '\.git') then
    Result := 'Esa es la carpeta de desarrollo de Gancho. Elegí otra.'
  else if not EsGancho and not CarpetaVacia(WizardDirValue) then
    Result := 'Esa carpeta ya tiene otras cosas. Elegí una carpeta nueva.'
  else if EsGancho and StrToVersion(VersionInstalada, Instalada) and StrToVersion('{#Version}', Nueva)
    and (ComparePackedVersion(Instalada, Nueva) > 0) then
    Result := 'Ya tenés una versión más nueva (' + VersionInstalada + ') que la de este instalador ({#Version}).';
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var
  Error: String;
begin
  if CurPageID = wpSelectDir then
    Error := ProblemaDeCarpeta
  else if CurPageID = Clave.ID then begin
    if Length(Clave.Values[0]) < 8 then
      Error := 'La clave tiene que tener al menos 8 caracteres.'
    else if Length(Clave.Values[0]) > 36 then
      Error := 'La clave es demasiado larga: como mucho, 36 caracteres.'
    else if Clave.Values[0] <> Clave.Values[1] then
      Error := 'Las dos claves no coinciden.';
  end else if CurPageID = Backup.ID then begin
    Backup.Values[0] := Trim(Backup.Values[0]);
    if (Backup.Values[0] <> '') and ((Copy(Backup.Values[0], 2, 2) <> ':\') or (Pos('''', Backup.Values[0]) > 0)) then
      Error := 'Tiene que ser una ruta completa, como E:\backups.';
  end;
  Result := Error = '';
  if not Result then SuppressibleMsgBox(Error, mbError, MB_OK, IDOK);
end;

{ Gancho abierto tendria sus archivos en uso. }
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Codigo: Integer;
begin
  Result := ProblemaDeCarpeta;
  if (Result = '') and FileExists(ExpandConstant('{app}\detener.bat')) then
    Exec(ExpandConstant('{cmd}'), '/c .\detener.bat <nul', ExpandConstant('{app}'), SW_HIDE, ewWaitUntilTerminated, Codigo);
end;

function SiNo(Valor: Boolean): String;
begin
  if Valor then Result := 's' else Result := 'n';
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Comando, Registro: String;
  Codigo: Integer;
begin
  if CurStep <> ssPostInstall then Exit;
  WizardForm.StatusLabel.Caption := 'Configurando Gancho...';
  { Por entorno y no como argumentos: hay una clave, y nombres con comillas. }
  SetEnvironmentVariable('GANCHO_NEGOCIO', Trim(Negocio.Values[0]));
  SetEnvironmentVariable('GANCHO_DUENO', Trim(Negocio.Values[1]));
  SetEnvironmentVariable('GANCHO_CLAVE', Clave.Values[0]);
  SetEnvironmentVariable('GANCHO_BACKUP', Backup.Values[0]);

  ForceDirectories(ExpandConstant('{app}\data'));
  Registro := ExpandConstant('{app}\data\instalacion.log');
  Comando := 'powershell -NoProfile -ExecutionPolicy Bypass -File instalar.ps1 -DesdeExe' +
    ' -Carpeta "' + ExpandConstant('{app}') + '"' +
    ' -Demo ' + SiNo(Opciones.Values[0]) + ' -Red ' + SiNo(Opciones.Values[1]);
  { Para probar el instalador sin tocar el escritorio: /SINACCESOS=1 }
  if ExpandConstant('{param:SINACCESOS|0}') = '1' then Comando := Comando + ' -SinAbrir';
  Fallo := not Exec(ExpandConstant('{cmd}'), '/c "' + Comando + ' > "' + Registro + '" 2>&1"',
    ExpandConstant('{app}'), SW_HIDE, ewWaitUntilTerminated, Codigo) or (Codigo <> 0);
  SetEnvironmentVariable('GANCHO_CLAVE', '');
  if Fallo then
    SuppressibleMsgBox('Gancho se copió, pero no se pudo configurar. El detalle está en ' + Registro, mbCriticalError, MB_OK, IDOK);
end;

function GetCustomSetupExitCode: Integer;
begin
  if Fallo then Result := 1 else Result := 0;
end;
