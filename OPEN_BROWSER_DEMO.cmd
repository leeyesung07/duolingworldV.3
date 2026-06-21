@echo off
setlocal
cd /d "%~dp0"
if not exist "src\renderer\index.html" (
  echo ERROR: src\renderer\index.html was not found.
  pause
  exit /b 1
)
start "" "%~dp0src\renderer\index.html"
endlocal
