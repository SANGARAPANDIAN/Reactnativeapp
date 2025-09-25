@echo off
echo 🧪 Starting Comprehensive OAuth Testing - Permanent Solution...
echo ========================================================

REM Test 1: Build fresh APK
echo 📱 Step 1: Building fresh APK with permanent solution...
cd /d "d:\Amenity\Mob_App\RestaurantAppClean"
call npx eas build --platform android --local --clear-cache
if %errorlevel% neq 0 (
    echo ❌ APK build failed
    pause
    exit /b 1
)
echo ✅ APK build successful

REM Test 2: Install APK
echo 📲 Step 2: Installing APK on device...
for /f "delims=" %%i in ('dir /b /s *.apk 2^>nul ^| findstr /v "node_modules"') do set "apk_file=%%i"
adb install -r "%apk_file%"
if %errorlevel% neq 0 (
    echo ❌ APK installation failed
    pause
    exit /b 1
)
echo ✅ APK installed successfully

REM Test 3: Launch and monitor
echo 🔍 Step 3: Launching app and monitoring OAuth flow...
adb shell am start -n com.restaurant.app/.MainActivity

echo 📋 Monitoring logs for OAuth flow...
echo 🔍 Looking for permanent solution indicators:
echo    - Primary method attempts
echo    - Alternative method fallback
echo    - Session establishment
echo    - Error handling

REM Clear logs and monitor
adb logcat -c
echo Starting log monitoring... Press Ctrl+C to stop
adb logcat | findstr /i "Google OAuth Session Primary Alternative Permanent"

echo.
echo 🎯 Testing Complete!
echo ===================
echo.
echo ✅ What to verify:
echo 1. Primary method: OAuth with custom scheme redirect
echo 2. Alternative method: System browser with session polling
echo 3. Fallback mechanism works when primary fails
echo 4. Domain validation (@sece.ac.in) enforced
echo 5. User integration with user_table successful
echo.
echo 🚀 The permanent solution provides:
echo    - Dual authentication methods
echo    - Aggressive session monitoring
echo    - Comprehensive error handling
echo    - Production-ready OAuth flow
echo.
echo 📱 Test the Google authentication now!
pause