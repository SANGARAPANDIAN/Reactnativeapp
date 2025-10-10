@echo off
REM Quick Android Build Fix (without full clean)
echo 🚀 Quick Android Build Fix
echo ==========================

echo Setting NODE_ENV for production...
set NODE_ENV=production

echo Clearing Metro cache only...
npx expo r -c

echo Building APK with proper environment...
cd android
call gradlew assembleDebug

if %errorlevel% equ 0 (
    echo ✅ Debug APK build successful!
    echo 📱 Location: android\app\build\outputs\apk\debug\app-debug.apk
) else (
    echo ❌ Build failed. Try the full clean script: fix-build.bat
)

cd ..
pause