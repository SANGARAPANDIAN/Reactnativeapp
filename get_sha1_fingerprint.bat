@echo off
echo =============================================
echo    Getting SHA-1 Fingerprint for Google OAuth
echo =============================================
echo.

echo [1] Getting DEBUG SHA-1 (for testing)...
echo.
keytool -list -v -alias androiddebugkey -keystore "%USERPROFILE%\.android\debug.keystore" -storepass android -keypass android 2>nul | findstr SHA1
echo.

echo [2] Getting RELEASE SHA-1 (for production APK)...
echo Looking for upload-keystore.jks in android/app directory...
echo.

cd /d "d:\Amenity\Mob_App\RestaurantAppClean\android\app"

if exist upload-keystore.jks (
    echo Found upload-keystore.jks
    echo Please enter the keystore password when prompted:
    keytool -list -v -alias upload -keystore upload-keystore.jks | findstr SHA1
) else (
    echo upload-keystore.jks not found in android/app directory
    echo.
    echo Looking for other keystore files...
    dir *.jks *.keystore 2>nul
    echo.
    echo If you have a different keystore file, run this command:
    echo keytool -list -v -alias YOUR_ALIAS -keystore YOUR_KEYSTORE_FILE.jks
)

echo.
echo =============================================
echo Copy the SHA1 fingerprint (without colons) to Google Cloud Console
echo =============================================
pause