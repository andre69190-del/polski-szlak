@echo off
REM Polski Szlak - lokale Commits zu GitHub hochladen (danach veroeffentlicht Coolify automatisch)
cd /d "%~dp0"
echo Lade zu GitHub hoch ... (kann bei vielen Tondateien 1-3 Minuten dauern)
echo ==== %DATE% %TIME% ==== > hochladen.log
git status -sb >> hochladen.log 2>&1
git -c http.postBuffer=524288000 push --progress >> hochladen.log 2>&1
set RC=%ERRORLEVEL%
type hochladen.log
if not "%RC%"=="0" (echo. & echo Hochladen hat nicht geklappt. Claude kann die Meldung in hochladen.log selbst lesen.) else (echo. & echo Fertig. In ca. 1-2 Minuten ist https://polski.arndt-software.de aktuell.)
echo.
pause
