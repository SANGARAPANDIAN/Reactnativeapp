@echo off
echo =============================================
echo    Android Build Fix Script
echo =============================================
echo.

echo [1/6] Stopping Gradle daemons...
cd /d "d:\Amenity\Mob_App\RestaurantAppClean\android"
call gradlew.bat --stop
echo.

echo [2/6] Killing any Java processes that might be locking files...
taskkill /F /IM java.exe /T 2>nul
taskkill /F /IM gradle.exe /T 2>nul
timeout /t 3 /nobreak >nul
echo.

echo [3/6] Clearing corrupted Gradle caches...
rmdir /s /q "%USERPROFILE%\.gradle\caches\8.13\transforms" 2>nul
rmdir /s /q "%USERPROFILE%\.gradle\caches\8.13\kotlin-dsl" 2>nul
rmdir /s /q "android\.gradle" 2>nul
rmdir /s /q "android\app\.cxx" 2>nul
rmdir /s /q "android\app\build" 2>nul
rmdir /s /q "android\build" 2>nul
echo.

echo [4/6] Waiting for file locks to release...
timeout /t 5 /nobreak >nul
echo.

echo [5/6] Starting fresh build with optimized settings...
call gradlew.bat clean
echo.

echo [6/6] Building release APK...
call gradlew.bat assembleRelease
echo.

echo =============================================
echo    Build Complete! Check android\app\build\outputs\apk\release\
echo =============================================
pause