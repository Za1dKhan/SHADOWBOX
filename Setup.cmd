@echo off
setlocal
pushd "%~dp0"
if exist .venv\Scripts\python.exe goto verify
py -3.12 -m venv --without-pip .venv || python -m venv --without-pip .venv || goto fail
:verify
.venv\Scripts\python.exe -c "import sys; assert sys.version_info >= (3,12)" || goto fail
.venv\Scripts\python.exe verify.py || goto fail
echo Ready. Launch Play.cmd.
popd
exit /b 0
:fail
echo Check that Python 3.12 is installed and the whole ZIP has been extracted.
pause
popd
exit /b 1
