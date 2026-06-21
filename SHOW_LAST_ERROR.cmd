@echo off
cd /d "%~dp0"
if exist DUOLINGO_WORLD_RUN_LOG.txt (
  notepad DUOLINGO_WORLD_RUN_LOG.txt
) else (
  echo No run log exists yet. Run RUN_APP.cmd first.
  pause
)
