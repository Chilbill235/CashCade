; Cashcade Windows installer options page.
; Lets the user choose shortcuts, startup and tray behavior before install.
!include "nsDialogs.nsh"
!include "LogicLib.nsh"

!ifndef BUILD_UNINSTALLER
Var DesktopOptionsDialog
Var DesktopShortcutCheckbox
Var StartupCheckbox
Var TrayCheckbox
Var NotificationsCheckbox
Var DesktopShortcutState
Var StartupState
Var TrayState
Var NotificationsState

!macro customPageAfterChangeDir
  Page custom CashcadeOptionsPageCreate CashcadeOptionsPageLeave
!macroend

Function CashcadeOptionsPageCreate
  nsDialogs::Create 1018
  Pop $DesktopOptionsDialog
  ${If} $DesktopOptionsDialog == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0 100% 30u "Choose how Cashcade sets up on this PC. These setup options are only here and in the app setup screen. Closing Cashcade always signs you out for security."
  Pop $0

  ${NSD_CreateCheckbox} 0 34u 100% 14u "Create a desktop shortcut"
  Pop $DesktopShortcutCheckbox
  ${NSD_Check} $DesktopShortcutCheckbox

  ${NSD_CreateCheckbox} 0 54u 100% 14u "Start Cashcade when Windows starts"
  Pop $StartupCheckbox

  ${NSD_CreateCheckbox} 0 74u 100% 14u "Minimize Cashcade to the system tray instead of the taskbar"
  Pop $TrayCheckbox
  ${NSD_Check} $TrayCheckbox

  ${NSD_CreateCheckbox} 0 94u 100% 14u "Show native Windows notifications for payouts, offers and alerts"
  Pop $NotificationsCheckbox
  ${NSD_Check} $NotificationsCheckbox

  ${NSD_CreateLabel} 0 122u 100% 24u "The app loads the live Cashcade site, so future site updates arrive without reinstalling."
  Pop $0

  nsDialogs::Show
FunctionEnd

Function CashcadeOptionsPageLeave
  ${NSD_GetState} $DesktopShortcutCheckbox $DesktopShortcutState
  ${NSD_GetState} $StartupCheckbox $StartupState
  ${NSD_GetState} $TrayCheckbox $TrayState
  ${NSD_GetState} $NotificationsCheckbox $NotificationsState

  ${If} $DesktopShortcutState == 1
    StrCpy $DesktopShortcutState "1"
  ${Else}
    StrCpy $DesktopShortcutState "0"
  ${EndIf}
  ${If} $StartupState == 1
    StrCpy $StartupState "1"
  ${Else}
    StrCpy $StartupState "0"
  ${EndIf}
  ${If} $TrayState == 1
    StrCpy $TrayState "1"
  ${Else}
    StrCpy $TrayState "0"
  ${EndIf}
  ${If} $NotificationsState == 1
    StrCpy $NotificationsState "1"
  ${Else}
    StrCpy $NotificationsState "0"
  ${EndIf}

  CreateDirectory "$APPDATA\Cashcade"
  WriteINIStr "$APPDATA\Cashcade\desktop.ini" "install" "desktopShortcut" "$DesktopShortcutState"
  WriteINIStr "$APPDATA\Cashcade\desktop.ini" "install" "startWithWindows" "$StartupState"
  WriteINIStr "$APPDATA\Cashcade\desktop.ini" "install" "minimizeToTray" "$TrayState"
  WriteINIStr "$APPDATA\Cashcade\desktop.ini" "install" "notifications" "$NotificationsState"
FunctionEnd
!endif

!macro customInstall
  ; Desktop shortcut is created here so the checkbox actually controls it.
  ${If} $DesktopShortcutState == "1"
    CreateShortCut "$DESKTOP\Cashcade.lnk" "$INSTDIR\Cashcade.exe"
  ${Else}
    Delete "$DESKTOP\Cashcade.lnk"
  ${EndIf}
  ; Remove old startup folder shortcut: the app itself registers Windows startup
  ; from the saved option, so only one autostart entry exists.
  Delete "$SMSTARTUP\Cashcade.lnk"
  ; Save first-run choices for the app to read on launch.
  CreateDirectory "$APPDATA\Cashcade"
  WriteINIStr "$APPDATA\Cashcade\desktop.ini" "install" "desktopShortcut" "$DesktopShortcutState"
  WriteINIStr "$APPDATA\Cashcade\desktop.ini" "install" "startWithWindows" "$StartupState"
  WriteINIStr "$APPDATA\Cashcade\desktop.ini" "install" "minimizeToTray" "$TrayState"
  WriteINIStr "$APPDATA\Cashcade\desktop.ini" "install" "notifications" "$NotificationsState"
!macroend

!macro customUnInstall
  Delete "$SMSTARTUP\Cashcade.lnk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Cashcade"
!macroend
