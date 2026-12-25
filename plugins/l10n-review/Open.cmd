@echo off
setlocal
title L10n Review 0.1.1 Beta 1
if "%~1"=="" (
    python -X utf8 -B "%~dp0skills\l10n-review\scripts\yiyue.py" "%~dp0examples\example.tsv"
) else (
    python -X utf8 -B "%~dp0skills\l10n-review\scripts\yiyue.py" %*
)
if errorlevel 1 pause
