@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
title DUOLINGO WORLD - Vosk Offline Launcher v8 CSP Fix
set "LOG=%~dp0DUOLINGO_WORLD_RUN_LOG.txt"

>"%LOG%" echo ===== DUOLINGO WORLD RUN LOG v8 =====
>>"%LOG%" echo Started: %DATE% %TIME%
>>"%LOG%" echo Folder: %CD%

echo ========================================
echo DUOLINGO WORLD - Vosk Offline v8 CSP Fix
echo ========================================
echo.

echo [0/5] Checking Node.js and npm...
where node.exe >nul 2>nul
if errorlevel 1 goto NO_NODE
where npm.cmd >nul 2>nul
if errorlevel 1 goto NO_NPM

for /f "delims=" %%V in ('node -v 2^>nul') do set "NODE_VERSION=%%V"
for /f "delims=" %%V in ('npm.cmd -v 2^>nul') do set "NPM_VERSION=%%V"
echo Node.js: !NODE_VERSION!
echo npm: !NPM_VERSION!
>>"%LOG%" echo Node.js: !NODE_VERSION!
>>"%LOG%" echo npm: !NPM_VERSION!

if not exist package.json goto MISSING_FILES

if exist package-lock.json (
  findstr /I /C:"applied-caas-gateway" package-lock.json >nul 2>nul
  if not errorlevel 1 (
    echo [1/5] Removing incompatible package-lock.json...
    >>"%LOG%" echo Removed internal-only package-lock.json.
    del /f /q package-lock.json >nul 2>nul
  )
)

if exist node_modules\.bin\electron.cmd goto VERIFY

echo [1/5] Installing Electron and Vosk packages...
echo This can take several minutes on the first run.
>>"%LOG%" echo.
>>"%LOG%" echo ===== npm install: official registry =====
call npm.cmd install --registry=https://registry.npmjs.org/ --no-audit --no-fund >>"%LOG%" 2>&1
if not errorlevel 1 goto VERIFY

echo.
echo Official Electron download failed. Retrying with an alternate mirror...
>>"%LOG%" echo.
>>"%LOG%" echo ===== npm install: alternate Electron mirror =====
if exist node_modules rmdir /s /q node_modules
set "ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/"
call npm.cmd install --registry=https://registry.npmjs.org/ --no-audit --no-fund >>"%LOG%" 2>&1
if errorlevel 1 goto INSTALL_FAILED

:VERIFY
echo [2/5] Checking source files...
>>"%LOG%" echo.
>>"%LOG%" echo ===== npm run check =====
call npm.cmd run check >>"%LOG%" 2>&1
if errorlevel 1 goto SYNTAX_FAILED

echo [3/5] Preparing Vosk WebAssembly...
>>"%LOG%" echo.
>>"%LOG%" echo ===== npm run prepare:vosk =====
call npm.cmd run prepare:vosk >>"%LOG%" 2>&1
if errorlevel 1 goto PREPARE_FAILED

echo [4/5] Starting DUOLINGO WORLD...
>>"%LOG%" echo.
>>"%LOG%" echo ===== electron start =====
call node_modules\.bin\electron.cmd . >>"%LOG%" 2>&1
if errorlevel 1 goto START_FAILED

echo [5/5] App closed normally.
goto SUCCESS

:NO_NODE
echo.
echo [ERROR] Node.js is not installed or is not in PATH.
echo Install a current Node.js LTS version, restart Windows, and try again.
>>"%LOG%" echo ERROR: Node.js was not found in PATH.
start "" "https://nodejs.org/en/download/"
goto FAIL

:NO_NPM
echo.
echo [ERROR] npm was not found. Reinstall Node.js LTS and restart Windows.
>>"%LOG%" echo ERROR: npm.cmd was not found in PATH.
goto FAIL

:MISSING_FILES
echo.
echo [ERROR] package.json was not found.
echo Extract the ZIP completely before running this file.
>>"%LOG%" echo ERROR: package.json missing.
goto FAIL

:INSTALL_FAILED
echo.
echo [ERROR] Package installation failed after two download attempts.
echo Open DUOLINGO_WORLD_RUN_LOG.txt and copy the final 30 lines.
>>"%LOG%" echo ERROR: npm install failed after official and mirror attempts.
goto FAIL

:SYNTAX_FAILED
echo.
echo [ERROR] Source syntax check failed.
>>"%LOG%" echo ERROR: syntax check failed.
goto FAIL

:PREPARE_FAILED
echo.
echo [ERROR] Vosk WebAssembly preparation failed.
>>"%LOG%" echo ERROR: prepare:vosk failed.
goto FAIL

:START_FAILED
echo.
echo [ERROR] Electron could not start.
>>"%LOG%" echo ERROR: Electron start failed.
goto FAIL

:FAIL
echo.
echo ========================================
echo The app did not start.
echo Detailed error log:
echo %LOG%
echo.
echo Please copy the LAST 30 LINES of that file if you need more help.
echo ========================================
echo.
pause
exit /b 1

:SUCCESS
>>"%LOG%" echo Finished: %DATE% %TIME%
endlocal
