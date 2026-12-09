' Inicia o AutomatiZA em segundo plano, sem janela de terminal.
' É chamado pelo atalho na pasta Inicializar do Windows (liga junto com o PC)
' e pelo atalho "AutomatiZA" quando o sistema ainda não está rodando.
Option Explicit

Dim shell, fso, pasta, ambiente
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
pasta = fso.GetParentFolderName(WScript.ScriptFullName)

' Os dados do restaurante ficam fora da pasta do programa, para uma
' atualização ou desinstalação não apagar os pedidos.
Set ambiente = shell.Environment("Process")
ambiente("PASTA_DADOS") = shell.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\AutomatiZA\dados"

shell.CurrentDirectory = pasta
shell.Run """" & pasta & "\runtime\automatiza-servidor.exe"" """ & pasta & "\server\supervisor.js""", 0, False
