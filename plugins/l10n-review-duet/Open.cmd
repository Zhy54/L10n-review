@echo off
setlocal
title L10n Review Duet 0.1.1 Beta 1
if "%~1"=="" (
    python -X utf8 -B "%~dp0skills\l10n-review-duet\scripts\duiye.py" "%~dp0examples\Reading.tsv"
) else (
    python -X utf8 -B "%~dp0skills\l10n-review-duet\scripts\duiye.py" %*
)
if errorlevel 1 pause
