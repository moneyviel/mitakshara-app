'use strict';
/* Windows update helper script (no Electron needed, so CI can test it on its own).
   It waits until the running Mitakshara has fully closed, runs the installer silently,
   waits for it to finish, then opens Mitakshara again. */
const q = s => String(s).replace(/"/g, '');
function windowsScript({ pid, installer, exe, version }) {
  const p = String(Number(pid));
  return [
    '@echo off',
    'setlocal',
    'set /a n=0',
    ':wait',
    `tasklist /FI "PID eq ${p}" /NH 2>nul | find " ${p} " >nul`,
    'if errorlevel 1 goto go',
    'set /a n+=1',
    'if %n% geq 60 goto go',
    'ping -n 2 127.0.0.1 >nul',
    'goto wait',
    ':go',
    `start "" /wait "${q(installer)}" /S --updated`,
    'ping -n 2 127.0.0.1 >nul',
    `start "" "${q(exe)}" --mk-updated=${q(version).replace(/[^0-9.]/g, '')}`,
    'exit /b 0',
    '',
  ].join('\r\n');
}
module.exports = { windowsScript };
