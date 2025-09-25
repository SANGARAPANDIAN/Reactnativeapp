@echo off
echo 🔧 OAuth Navigation Fix - Testing Script
echo =========================================

REM Build and install fresh APK
echo 📱 Building fresh APK with navigation fixes...
cd /d "d:\Amenity\Mob_App\RestaurantAppClean"
call npx eas build --platform android --local --clear-cache
if %errorlevel% neq 0 (
    echo ❌ APK build failed
    pause
    exit /b 1
)

REM Install APK
echo 📲 Installing APK...
for /f "delims=" %%i in ('dir /b /s *.apk 2^>nul ^| findstr /v "node_modules"') do set "apk_file=%%i"
adb install -r "%apk_file%"
if %errorlevel% neq 0 (
    echo ❌ APK installation failed
    pause
    exit /b 1
)

echo ✅ APK installed successfully

REM Launch app and monitor
echo 🚀 Launching app with navigation debugging...
adb shell am start -n com.restaurant.app/.MainActivity

echo 📋 Monitoring for navigation issues...
echo 🔍 Watch for these key indicators:
echo    - "Auth state changed" logs
echo    - "Supabase auth state changed" logs  
echo    - "Redux OAuth success reducer triggered"
echo    - "AppNavigator auth state" logs
echo    - Navigation between Auth and Main screens

REM Clear logs and start monitoring
adb logcat -c
echo Starting detailed log monitoring... Press Ctrl+C to stop
echo.
adb logcat | findstr /i "Auth OAuth Redux Navigator Supabase Session navigation isAuthenticated"

echo.
echo 🎯 TESTING STEPS:
echo 1. Try Google authentication
echo 2. Check if Debug Panel shows user data after OAuth
echo 3. Verify if navigation switches from Auth to Main
echo 4. If stuck, check Redux state vs Supabase session
echo.
echo 🔧 FIXES IMPLEMENTED:
echo - Added Supabase auth state listener
echo - Enhanced session restoration for OAuth users  
echo - Added manual Redux state update for OAuth
echo - Improved navigation debugging
echo - Added auth debug panel
echo.
pause