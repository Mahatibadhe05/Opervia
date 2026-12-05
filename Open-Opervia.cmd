@echo off
cd /d "%~dp0"
if not exist "frontend-import\Opervia-main\dist\index.html" (
    echo Opervia's frontend build is missing. See README.md.
    pause
    exit /b 1
)
echo Open http://127.0.0.1:8765 in Edge after the server starts.
".venv\Scripts\python.exe" api.py
pause
