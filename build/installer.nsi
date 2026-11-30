; Melee Coach installer, built natively with makensis (no Wine needed): node build/make-installer.js
; Installs per user into %LOCALAPPDATA%\Programs\Melee Coach, the same place as earlier versions,
; so it upgrades an existing install in place. Your games, clips and settings live in
; %APPDATA%\Melee Coach and are never touched, not even by the uninstaller.
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"

!define APP "Melee Coach"
!define EXE "Melee Coach.exe"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\{b9fc2113-cd6d-5d8b-913e-a773f877b03a}"
; VERSION, SRC and OUT are passed with /D

Name "${APP}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\${APP}"
InstallDirRegKey HKCU "${UNKEY}" "InstallLocation"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "${APP} ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "FileDescription" "${APP} installer"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "CompanyName" "Max Chacon"
VIAddVersionKey "LegalCopyright" ""

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TEXT "This installs ${APP} ${VERSION}.$\r$\n$\r$\nIf ${APP} is already installed, it's updated in place. Your games, clips and settings are kept.$\r$\n$\r$\nClick Next to continue."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Open ${APP}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function CloseApp
  nsExec::Exec 'taskkill /IM "${EXE}" /F'
  Pop $0
  Sleep 800
FunctionEnd
Function un.CloseApp
  nsExec::Exec 'taskkill /IM "${EXE}" /F'
  Pop $0
  Sleep 800
FunctionEnd

Section "Install"
  Call CloseApp
  ; replace the old program files (never the user data in %APPDATA%)
  RMDir /r "$INSTDIR\resources\app"
  RMDir /r "$INSTDIR\locales"
  SetOutPath "$INSTDIR"
  File /r "${SRC}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall ${APP}.exe"

  CreateShortCut "$DESKTOP\${APP}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\resources\app\build\icon.ico" 0
  CreateShortCut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\resources\app\build\icon.ico" 0

  WriteRegStr HKCU "${UNKEY}" "DisplayName" "${APP} ${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "Max Chacon"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\resources\app\build\icon.ico"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall ${APP}.exe"'
  WriteRegStr HKCU "${UNKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall ${APP}.exe" /S'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNKEY}" "EstimatedSize" "$0"
SectionEnd

Section "Uninstall"
  Call un.CloseApp
  Delete "$DESKTOP\${APP}.lnk"
  Delete "$SMPROGRAMS\${APP}.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNKEY}"
SectionEnd
