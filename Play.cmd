@echo off
pushd "%~dp0"
call Setup.cmd || exit /b 1
.venv\Scripts\python.exe launch.py %*
if errorlevel 1 pause
popd
