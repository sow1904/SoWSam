@echo off
rem SoWSam: serves the game on this computer (tools/serve.py) and opens it
rem in the browser. Opened straight from index.html (file://) the 3D map cannot start.
chcp 65001 >nul
cd /d "%~dp0"
set PORT=8765
set URL=http://localhost:%PORT%/

rem Already being served (another window)? Just open the game.
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://127.0.0.1:%PORT%/index.html' | Out-Null; exit 0 } catch { exit 1 }"
if not errorlevel 1 (
  start "" "%URL%"
  exit /b 0
)

set PY=
python -c "import sys" >nul 2>nul && set PY=python
if not defined PY py -3 -c "import sys" >nul 2>nul && set PY=py -3
if not defined PY (
  echo 파이썬을 찾지 못했습니다. https://www.python.org 에서 설치한 뒤 다시 실행해 주세요.
  pause
  exit /b 1
)

rem Open the browser once the server answers, then keep the server in this window.
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i = 0; $i -lt 50; $i++) { try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 'http://127.0.0.1:%PORT%/index.html' | Out-Null; break } catch { Start-Sleep -Milliseconds 200 } }; Start-Process '%URL%'"
%PY% tools\serve.py %PORT%
if errorlevel 1 pause
