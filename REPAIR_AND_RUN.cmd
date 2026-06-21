@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title DUOLINGO WORLD - Vosk Clean Repair
set "LOG=%~dp0DUOLINGO_WORLD_REPAIR_LOG.txt"

>"%LOG%" echo ===== DUOLINGO WORLD VOSK REPAIR LOG =====
>>"%LOG%" echo Started: %DATE% %TIME%

echo ========================================
echo DUOLINGO WORLD - Vosk Clean Repair
echo ========================================
echo.

where node.exe >nul 2>nul
if errorlevel 1 goto NO_NODE
where npm.cmd >nul 2>nul
if errorlevel 1 goto NO_NPM
if not exist package.json goto MISSING_FILES

echo [1/4] Removing old package installation...
if exist node_modules rmdir /s /q node_modules
if exist package-lock.json del /f /q package-lock.json

echo [2/4] Checking npm cache...
call npm.cmd cache verify >>"%LOG%" 2>&1

echo [3/4] Reinstalling packages...
call npm.cmd install --registry=https://registry.npmjs.org/ --no-audit --no-fund >>"%LOG%" 2>&1
if errorlevel 1 goto INSTALL_FAILED

echo [4/4] Running launcher...
call RUN_APP.cmd
exit /b %errorlevel%

:NO_NODE
echo [ERROR] Node.js is not installed.
start "" "https://nodejs.org/en/download/"
goto FAIL
:NO_NPM
echo [ERROR] npm was not found. Reinstall Node.js LTS.
goto FAIL
:MISSING_FILES
echo [ERROR] package.json was not found. Extract the ZIP completely.
goto FAIL
:INSTALL_FAILED
echo [ERROR] Reinstallation failed. See:
echo %LOG%
goto FAIL
:FAIL
echo.
pause
exit /b 1
