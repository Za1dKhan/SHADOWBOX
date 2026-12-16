@echo off
setlocal
pushd "%~dp0"
if exist .venv\Scripts\python.exe goto verify
py -3.12 -m venv --without-pip .venv || python -m venv --without-pip .venv || goto fail
:verify
.venv\Scripts\python.exe -c "import sys; assert sys.version_info >= (3,12)" || goto fail
.venv\Scripts\python.exe verify.py || goto assetfail
echo Ready. Launch Play.cmd.
popd
exit /b 0
:assetfail
echo Check the file listed above against the repository or original ZIP.
goto stop
:fail
echo Check that Python 3.12 or newer is installed.
:stop
pause
popd
exit /b 1
