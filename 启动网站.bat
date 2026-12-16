@echo off
chcp 65001 >nul
rem 每次启动都带随机版本参数，确保浏览器不显示缓存的旧数据。
set "CHROME=C:\Program Files\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
if exist "%CHROME%" goto :chrome
start "" "%~dp0site\index.html"
exit /b 0
:chrome
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p = Resolve-Path '%~dp0site\index.html'; $u = [uri]::new($p.Path).AbsoluteUri; $v = Get-Random -Maximum 99999999; Start-Process -FilePath '%CHROME%' -ArgumentList '--new-window', ($u + '?v=' + $v)"
exit /b 0
