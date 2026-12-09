' Atalho "AutomatiZA": liga o sistema, se ainda não estiver rodando,
' e abre o painel no navegador.
Option Explicit

Const ENDERECO = "http://localhost:3000"

Dim shell, fso, pasta, i
Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
pasta = fso.GetParentFolderName(WScript.ScriptFullName)

If Not SistemaNoAr() Then
  shell.Run "wscript.exe """ & pasta & "\iniciar.vbs""", 0, True
  For i = 1 To 30
    WScript.Sleep 1000
    If SistemaNoAr() Then Exit For
  Next
End If

If SistemaNoAr() Then
  shell.Run ENDERECO
Else
  MsgBox "O AutomatiZA não conseguiu iniciar." & vbCrLf & vbCrLf & _
    "Reinicie o computador e tente de novo. Se continuar, envie para o suporte o arquivo:" & vbCrLf & _
    shell.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\AutomatiZA\dados\logs\sistema.log", _
    vbExclamation, "AutomatiZA"
End If

Function SistemaNoAr()
  Dim http
  SistemaNoAr = False
  On Error Resume Next
  Set http = CreateObject("MSXML2.ServerXMLHTTP.6.0")
  http.setTimeouts 1000, 1000, 1000, 1000
  http.Open "GET", ENDERECO & "/api/saude", False
  http.Send
  If Err.Number = 0 Then SistemaNoAr = (http.Status = 200)
  On Error GoTo 0
End Function
