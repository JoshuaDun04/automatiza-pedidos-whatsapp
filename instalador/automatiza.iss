; Instalador do AutomatiZA para Windows (Inno Setup 6).
; Não compile direto: rode "npm run instalador", que prepara a pasta
; dist-instalador\app (Node embutido + sistema) e chama o compilador.

#ifndef Versao
  #define Versao "0.0.0"
#endif

[Setup]
AppId={{CEC703B0-F8C2-4F17-A188-B5C1AE3530B6}
AppName=AutomatiZA
AppVersion={#Versao}
AppVerName=AutomatiZA {#Versao}
AppPublisher=AutomatiZA
; Instala só para o usuário atual, sem pedir senha de administrador.
PrivilegesRequired=lowest
DefaultDirName={localappdata}\Programs\AutomatiZA
DisableDirPage=yes
DisableProgramGroupPage=yes
OutputDir=..\dist-instalador
OutputBaseFilename=AutomatiZA-Instalador-{#Versao}
SetupIconFile=icone.ico
UninstallDisplayIcon={app}\icone.ico
UninstallDisplayName=AutomatiZA
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "pt"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Files]
Source: "..\dist-instalador\app\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

; Ao atualizar, remove a versão anterior do programa (os dados ficam em
; %LOCALAPPDATA%\AutomatiZA\dados e não são tocados).
[InstallDelete]
Type: filesandordirs; Name: "{app}\server"
Type: filesandordirs; Name: "{app}\node_modules"
Type: filesandordirs; Name: "{app}\web"

[Icons]
Name: "{autodesktop}\AutomatiZA"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\abrir.vbs"""; IconFilename: "{app}\icone.ico"; Comment: "Abrir o painel de pedidos"
Name: "{autoprograms}\AutomatiZA\AutomatiZA"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\abrir.vbs"""; IconFilename: "{app}\icone.ico"; Comment: "Abrir o painel de pedidos"
Name: "{autoprograms}\AutomatiZA\Senha do painel"; Filename: "{localappdata}\AutomatiZA\dados\senha-do-painel.txt"
Name: "{autoprograms}\AutomatiZA\Pasta de dados e backups"; Filename: "{localappdata}\AutomatiZA\dados"
; Liga o sistema junto com o Windows, sem abrir janela.
Name: "{userstartup}\AutomatiZA"; Filename: "{sys}\wscript.exe"; Parameters: """{app}\iniciar.vbs"""; IconFilename: "{app}\icone.ico"

[Run]
Filename: "{sys}\wscript.exe"; Parameters: """{app}\abrir.vbs"""; Description: "Abrir o AutomatiZA agora"; Flags: postinstall nowait skipifsilent

[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/F /T /IM automatiza-servidor.exe"; Flags: runhidden; RunOnceId: "ParaServidor"

[Code]
// Fecha o sistema antes de instalar uma versão nova por cima.
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Codigo: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /T /IM automatiza-servidor.exe', '', SW_HIDE, ewWaitUntilTerminated, Codigo);
  Sleep(1500);
  Result := '';
end;
