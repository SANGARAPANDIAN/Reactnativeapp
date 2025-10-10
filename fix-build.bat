@echo off
REM Android APK Build Fix Script for Windows
REM This script addresses the build issues you encountered

echo 🔧 Android APK Build Fix Script
echo ===============================

echo.
echo 📝 Issues being addressed:
echo    1. NODE_ENV environment variable
echo    2. Metro bundler cache issues
echo    3. Release build configuration

echo.
echo 🧹 Step 1: Cleaning project...
echo ----------------------------------------

REM Clean Metro cache
echo Clearing Metro cache...
npx expo r -c 2>nul

REM Clean Gradle cache
echo Clearing Gradle cache...
cd android
call gradlew clean 2>nul
cd ..

REM Clear node_modules and reinstall (optional but recommended)
echo Clearing node_modules...
rmdir /s /q node_modules 2>nul
rmdir /s /q android\.gradle 2>nul

echo.
echo 📦 Step 2: Reinstalling dependencies...
echo ----------------------------------------
npm install

echo.
echo 🏗️ Step 3: Building release APK with proper environment...
echo --------------------------------------------------------

REM Set NODE_ENV for production build
set NODE_ENV=production

REM Navigate to android directory
cd android

REM Build release APK with environment variables
echo Building release APK...
call gradlew assembleRelease

if %errorlevel% equ 0 (
    echo.
    echo ✅ BUILD SUCCESSFUL!
    echo 📱 APK Location: android\app\build\outputs\apk\release\app-release.apk
    echo.
    echo 🧪 Installation commands:
    echo    adb install app\build\outputs\apk\release\app-release.apk
    echo.
    echo 📝 If you want debug APK instead, run:
    echo    call gradlew assembleDebug
    echo.
) else (
    echo.
    echo ❌ BUILD FAILED!
    echo.
    echo 🔍 Troubleshooting steps:
    echo    1. Check if all environment variables are set in .env file
    echo    2. Verify Android SDK is properly configured
    echo    3. Try debug build instead: gradlew assembleDebug
    echo    4. Check Metro logs for specific JavaScript errors
    echo.
    echo 💡 Alternative commands to try:
    echo    - NODE_ENV=production gradlew assembleRelease
    echo    - gradlew assembleDebug (for debug build)
    echo    - gradlew --stacktrace assembleRelease (for detailed errors)
)

cd ..

echo.
echo 🔧 Build script completed.
pause