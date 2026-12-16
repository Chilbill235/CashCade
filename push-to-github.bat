@echo off
setlocal enabledelayedexpansion
title Push CashCade to GitHub
color 0A

:: Always run inside the exact folder where this .bat file sits
cd /d "%~dp0"

set REPO_URL=https://github.com/Chilbill235/CashCade.git

echo ============================================================
echo   CASHCADE GITHUB AUTO-UPLOAD ^& PUSH SCRIPT
echo   Folder: %cd%
echo   Target: %REPO_URL%
echo ============================================================
echo.

:: 1. Verify Git is installed
where git >nul 2>nul
if %errorlevel% neq 0 (
    color 0C
    echo [ERROR] Git is not installed or not in your PATH.
    echo Download Git from https://git-scm.com/download/win and try again.
    echo.
    pause
    exit /b 1
)

:: 2. Initialize Git repo if this folder isn't one yet
if not exist ".git" (
    echo [INFO] Initializing Git repository...
    git init
    git branch -M main
    echo.
)

:: 3. Safety check: make sure secrets and node_modules stay ignored
if not exist ".gitignore" (
    echo [INFO] Creating safe .gitignore so .env and node_modules are not uploaded...
    (
        echo node_modules/
        echo .next/
        echo .env
        echo .env.local
        echo .env*.local
        echo .DS_Store
    ) > .gitignore
)

:: 4. Ensure origin points directly to https://github.com/Chilbill235/CashCade.git
git remote get-url origin >nul 2>nul
if %errorlevel% neq 0 (
    git remote add origin "%REPO_URL%"
    echo [OK] Linked origin to %REPO_URL%
) else (
    git remote set-url origin "%REPO_URL%"
)

:: 5. Detect current branch (defaults to main)
for /f "delims=" %%b in ('git branch --show-current') do set BRANCH=%%b
if "%BRANCH%"=="" (
    set BRANCH=main
    git checkout -b main >nul 2>nul
)

:: 6. Stage all new, modified, and deleted files
echo [1/3] Staging all files...
git add -A

:: Check if there are actually any changes to commit
git diff --cached --quiet
if %errorlevel% equ 0 (
    echo.
    echo [INFO] No new local changes to commit. Pushing current %BRANCH% branch...
    git push -u origin %BRANCH%
    echo.
    pause
    exit /b 0
)

:: 7. Optional commit message (press Enter for automatic timestamp)
echo.
set /p COMMIT_MSG="Enter update note (or just press Enter for auto-message): "
if "%COMMIT_MSG%"=="" (
    set COMMIT_MSG=Update CashCade (%date% %time:~0,5%)
)

echo.
echo [2/3] Committing changes: "%COMMIT_MSG%"
git commit -m "%COMMIT_MSG%"
if %errorlevel% neq 0 (
    color 0C
    echo.
    echo [ERROR] Commit failed. If this is your first time using Git on this PC, run:
    echo   git config --global user.name "Your Name"
    echo   git config --global user.email "you@example.com"
    echo.
    pause
    exit /b 1
)

:: 8. Push to GitHub
echo.
echo [3/3] Uploading and pushing to %REPO_URL% (%BRANCH%)...
git push -u origin %BRANCH%
if %errorlevel% neq 0 (
    color 0E
    echo.
    echo [WARN] Normal push was rejected (remote may have newer commits).
    set /p PULL_FIRST="Pull and rebase remote changes now? (y/n): "
    if /i "!PULL_FIRST!"=="y" (
        git pull --rebase origin %BRANCH%
        git push -u origin %BRANCH%
    )
)

echo.
echo ============================================================
echo   DONE! All files pushed to %REPO_URL% (%BRANCH%).
echo ============================================================
echo.
pause