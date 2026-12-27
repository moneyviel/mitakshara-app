; Mitakshara: after a silent update (started by the app with --force-run), open the app again once the files are in place.
; It is started directly with a normal window (no command prompt, so no black window, and never hidden).
!macro customInstall
  ${if} ${Silent}
  ${andIf} ${isForceRun}
    Sleep 2500
    ExecShell "open" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "--mk-updated" SW_SHOWNORMAL
  ${endIf}
!macroend
