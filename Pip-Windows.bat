@echo off
chcp 65001 >nul
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  python tools\pip_panel.py --open %*
) else (
  py -3 tools\pip_panel.py --open %*
)
