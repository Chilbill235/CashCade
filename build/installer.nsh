; Cashcade Windows installer pages.
; Branded welcome page, setup options page, and finish page. The standard
; directory and file-copy progress pages stay, with branded header/sidebar art
; from electron-builder.yml.

!include "nsDialogs.nsh"
!include "LogicLib.nsh"

; Brand palette (Windows COLORREF is 0xBBGGRR).
!define CC_BG_DARK    "0x170F0B" ; #0B0F17
!define CC_BG_CARD    "0x211812" ; #121821
!define CC_TEXT_MAIN  "0xF8EEE8" ; #E8EEF8
!define CC_TEXT_MUTED "0xB09B8B" ; #8B9BB0
!define CC_TEXT_DIM   "0x8A7161" ; #61718A
!define CC_MINT       "0xC0F24E" ; #4EF2C0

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

Var WelcomeDialog
Var FinishDialog
Var FinishRunCheckbox
Var FinishRunState
Var WelcomeTitleFont
Var WelcomeHeadingFont
Var SectionFont
Var BodyFont
Var SmallFont

Function CashcadeInitFonts
  CreateFont $WelcomeTitleFont "Segoe UI" 19 800
  CreateFont $WelcomeHeadingFont "Segoe UI" 15 700
  CreateFont $SectionFont "Segoe UI" 9 700
  CreateFont $BodyFont "Segoe UI" 11 400
  CreateFont $SmallFont "Segoe UI" 9 400
FunctionEnd

; Paints the whole page area dark and returns the control handle.
Function CashcadePageBackground
  ${NSD_CreateLabel} 0 0 100% 100% ""
  Pop $0
  SetCtlColors $0 "${CC_TEXT_MAIN}" "${CC_BG_DARK}"
  Push $0
FunctionEnd

; ---------------------------------------------------------------- Welcome ---
!macro customWelcomePage
  Page custom CashcadeWelcomeCreate CashcadeWelcomeLeave
!macroend

Function CashcadeWelcomeCreate
  nsDialogs::Create 1018
  Pop $WelcomeDialog
  ${If} $WelcomeDialog == error
    Abort
  ${EndIf}
  Call CashcadeInitFonts
  Call CashcadePageBackground
  Pop $R0

  ; Mint accent strip under the title.
  ${NSD_CreateLabel} 0 6 12u 2u ""
  Pop $R1
  SetCtlColors $R1 "${CC_MINT}" "${CC_MINT}"

  ${NSD_CreateLabel} 0 14 100% 12u "WINDOWS DESKTOP APP"
  Pop $R1
  SendMessage $R1 0x0030 $SectionFont 1
  SetCtlColors $R1 "${CC_MINT}" "${CC_BG_DARK}"

  ${NSD_CreateLabel} 0 28 100% 24u "Welcome to Cashcade"
  Pop $R1
  SendMessage $R1 0x0030 $WelcomeTitleFont 1
  SetCtlColors $R1 "${CC_TEXT_MAIN}" "${CC_BG_DARK}"

  ${NSD_CreateLabel} 0 54 100% 26u "Complete surveys, offers and app tasks, then cash out in crypto. This wizard installs the Cashcade desktop app on this PC."
  Pop $R1
  SendMessage $R1 0x0030 $BodyFont 1
  SetCtlColors $R1 "${CC_TEXT_MUTED}" "${CC_BG_DARK}"

  ; Three feature cards.
  ${NSD_CreateLabel} 0 88 100% 24u "  Instant crypto payouts   -   Track every payout on-chain"
  Pop $R1
  SendMessage $R1 0x0030 $BodyFont 1
  SetCtlColors $R1 "${CC_TEXT_MAIN}" "${CC_BG_CARD}"

  ${NSD_CreateLabel} 0 116 100% 24u "  Live site updates   -   No reinstall when the site updates"
  Pop $R1
  SendMessage $R1 0x0030 $BodyFont 1
  SetCtlColors $R1 "${CC_TEXT_MAIN}" "${CC_BG_CARD}"

  ${NSD_CreateLabel} 0 144 100% 24u "  Native Windows alerts   -   Payouts and login alerts in Windows"
  Pop $R1
  SendMessage $R1 0x0030 $BodyFont 1
  SetCtlColors $R1 "${CC_TEXT_MAIN}" "${CC_BG_CARD}"

  ${NSD_CreateLabel} 0 174 100% 10u "Next: choose setup options and install files."
  Pop $R1
  SendMessage $R1 0x0030 $SmallFont 1
  SetCtlColors $R1 "${CC_TEXT_DIM}" "${CC_BG_DARK}"

  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 0x000C 0 "STR:Continue"

  nsDialogs::Show
FunctionEnd

Function CashcadeWelcomeLeave
FunctionEnd

; ---------------------------------------------------------------- Options ---
!macro customPageAfterChangeDir
  Page custom CashcadeOptionsPageCreate CashcadeOptionsPageLeave
!macroend

Function CashcadeOptionsPageCreate
  nsDialogs::Create 1018
  Pop $DesktopOptionsDialog
  ${If} $DesktopOptionsDialog == error
    Abort
  ${EndIf}
  Call CashcadeInitFonts
  Call CashcadePageBackground
  Pop $R0

  ${NSD_CreateLabel} 0 0 100% 16u "Choose your setup options"
  Pop $R1
  SendMessage $R1 0x0030 $WelcomeHeadingFont 1
  SetCtlColors $R1 "${CC_TEXT_MAIN}" "${CC_BG_DARK}"

  ${NSD_CreateLabel} 0 17 100% 10u "You can change these any time in Settings or the tray menu."
  Pop $R1
  SendMessage $R1 0x0030 $SmallFont 1
  SetCtlColors $R1 "${CC_TEXT_MUTED}" "${CC_BG_DARK}"

  ; Shortcuts & startup card.
  ${NSD_CreateLabel} 0 32 100% 64u ""
  Pop $R1
  SetCtlColors $R1 "${CC_TEXT_MAIN}" "${CC_BG_CARD}"
  ${NSD_CreateLabel} 6 36 94% 9u "SHORTCUTS & STARTUP"
  Pop $R1
  SendMessage $R1 0x0030 $SectionFont 1
  SetCtlColors $R1 "${CC_MINT}" "${CC_BG_CARD}"

  ${NSD_CreateCheckbox} 9 48 92% 11u "Create a desktop shortcut"
  Pop $DesktopShortcutCheckbox
  SetCtlColors $DesktopShortcutCheckbox "${CC_TEXT_MAIN}" "${CC_BG_CARD}"
  ${NSD_Check} $DesktopShortcutCheckbox

  ${NSD_CreateCheckbox} 9 61 92% 11u "Start Cashcade with Windows"
  Pop $StartupCheckbox
  SetCtlColors $StartupCheckbox "${CC_TEXT_MAIN}" "${CC_BG_CARD}"

  ${NSD_CreateCheckbox} 9 74 92% 11u "Minimize to the system tray"
  Pop $TrayCheckbox
  SetCtlColors $TrayCheckbox "${CC_TEXT_MAIN}" "${CC_BG_CARD}"
  ${NSD_Check} $TrayCheckbox

  ; Alerts & updates card.
  ${NSD_CreateLabel} 0 102 100% 46u ""
  Pop $R1
  SetCtlColors $R1 "${CC_TEXT_MAIN}" "${CC_BG_CARD}"
  ${NSD_CreateLabel} 6 106 94% 9u "ALERTS & UPDATES"
  Pop $R1
  SendMessage $R1 0x0030 $SectionFont 1
  SetCtlColors $R1 "${CC_MINT}" "${CC_BG_CARD}"

  ${NSD_CreateCheckbox} 9 118 92% 11u "Show native Windows notifications"
  Pop $NotificationsCheckbox
  SetCtlColors $NotificationsCheckbox "${CC_TEXT_MAIN}" "${CC_BG_CARD}"
  ${NSD_Check} $NotificationsCheckbox

  ${NSD_CreateLabel} 9 131 90% 12u "Payouts, offer credits and login alerts appear as Windows toasts. Closing Cashcade always signs you out."
  Pop $R1
  SendMessage $R1 0x0030 $SmallFont 1
  SetCtlColors $R1 "${CC_TEXT_MUTED}" "${CC_BG_CARD}"

  ${NSD_CreateLabel} 0 154 100% 10u "The app loads the live Cashcade site, so updates arrive without reinstalling."
  Pop $R1
  SendMessage $R1 0x0030 $SmallFont 1
  SetCtlColors $R1 "${CC_TEXT_DIM}" "${CC_BG_DARK}"

  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 0x000C 0 "STR:Install Cashcade"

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

; ----------------------------------------------------------------- Finish ---
!macro customFinishPage
  Page custom CashcadeFinishCreate CashcadeFinishLeave
!macroend

Function CashcadeFinishCreate
  nsDialogs::Create 1018
  Pop $FinishDialog
  ${If} $FinishDialog == error
    Abort
  ${EndIf}
  Call CashcadeInitFonts
  Call CashcadePageBackground
  Pop $R0

  ${NSD_CreateLabel} 0 4 100% 10u "SETUP COMPLETE"
  Pop $R1
  SendMessage $R1 0x0030 $SectionFont 1
  SetCtlColors $R1 "${CC_MINT}" "${CC_BG_DARK}"

  ${NSD_CreateLabel} 0 18 100% 22u "Cashcade is ready"
  Pop $R1
  SendMessage $R1 0x0030 $WelcomeTitleFont 1
  SetCtlColors $R1 "${CC_TEXT_MAIN}" "${CC_BG_DARK}"

  ${NSD_CreateLabel} 0 44 100% 12u "The desktop app is installed on this PC and files are ready."
  Pop $R1
  SendMessage $R1 0x0030 $BodyFont 1
  SetCtlColors $R1 "${CC_TEXT_MUTED}" "${CC_BG_DARK}"

  ${NSD_CreateLabel} 0 62 100% 58u ""
  Pop $R1
  SetCtlColors $R1 "${CC_TEXT_MAIN}" "${CC_BG_CARD}"

  ${NSD_CreateLabel} 8 68 88% 12u "Installed to: $INSTDIR"
  Pop $R1
  SendMessage $R1 0x0030 $BodyFont 1
  SetCtlColors $R1 "${CC_TEXT_MAIN}" "${CC_BG_CARD}"

  ${NSD_CreateLabel} 8 84 88% 12u "Payouts, offers and alerts stay in sync with your account."
  Pop $R1
  SendMessage $R1 0x0030 $SmallFont 1
  SetCtlColors $R1 "${CC_TEXT_MUTED}" "${CC_BG_CARD}"

  ${NSD_CreateLabel} 8 98 88% 12u "Closing the app always signs you out for security."
  Pop $R1
  SendMessage $R1 0x0030 $SmallFont 1
  SetCtlColors $R1 "${CC_TEXT_MUTED}" "${CC_BG_CARD}"

  ${NSD_CreateCheckbox} 0 130 100% 12u "Open Cashcade now"
  Pop $FinishRunCheckbox
  SetCtlColors $FinishRunCheckbox "${CC_TEXT_MAIN}" "${CC_BG_DARK}"
  StrCpy $FinishRunState "1"
  ${if} ${isUpdated}
    StrCpy $FinishRunState "0"
  ${else}
    ${NSD_Check} $FinishRunCheckbox
  ${endif}

  ${NSD_CreateLabel} 0 154 100% 10u "You can change these options later in the app or the tray menu."
  Pop $R1
  SendMessage $R1 0x0030 $SmallFont 1
  SetCtlColors $R1 "${CC_TEXT_DIM}" "${CC_BG_DARK}"

  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 0x000C 0 "STR:Finish"

  nsDialogs::Show
FunctionEnd

Function CashcadeFinishLeave
  ${NSD_GetState} $FinishRunCheckbox $FinishRunState
  ${If} $FinishRunState == 1
    HideWindow
    ${If} $launchLink != ""
      ExecShell "open" "$launchLink"
    ${Else}
      ExecShell "open" "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
    ${EndIf}
  ${EndIf}
FunctionEnd
!endif

!macro customInstall
  SetDetailsPrint both
  DetailPrint "Saving your setup choices..."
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
  DetailPrint "Setup complete. Opening first-run setup on launch."
!macroend

!macro customUnInstall
  Delete "$SMSTARTUP\Cashcade.lnk"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Cashcade"
!macroend
