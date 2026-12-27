; Mitakshara: after a silent update started by an older version (which passes --force-run),
; open the app again once the files are in place. Newer versions reopen it themselves.
!macro customInstall
  ${if} ${Silent}
  ${andIf} ${isForceRun}
    ExecShell "open" "$SYSDIR\cmd.exe" '/d /c ping -n 4 127.0.0.1 >nul & start "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" --mk-updated' SW_HIDE
  ${endIf}
!macroend
