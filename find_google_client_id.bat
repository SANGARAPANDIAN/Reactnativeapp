@echo off
echo =============================================
echo    Find Your Google OAuth Client IDs
echo =============================================
echo.

echo Please check your Google Cloud Console manually:
echo.
echo 1. Go to: https://console.cloud.google.com/apis/credentials
echo 2. Look for OAuth 2.0 Client IDs
echo 3. Find entries with:
echo    - Type: Android
echo    - Package name: com.restaurant.app
echo.
echo If you see multiple Android Client IDs:
echo - Check the SHA-1 fingerprint matches your keystore
echo - Use the one created most recently
echo.
echo Copy the Client ID (format: xxxxxxxxx-xxxxxxxx.apps.googleusercontent.com)
echo and add it to your Supabase Google Auth provider configuration.
echo.
echo =============================================
echo Next: Update Supabase Authentication Provider
echo =============================================
echo.
echo 1. Go to your Supabase Dashboard
echo 2. Navigate to Authentication ^> Providers
echo 3. Click on Google provider
echo 4. Replace Client ID with your Android Client ID
echo 5. Add redirect URL: com.restaurant.app:/oauth2redirect
echo.
pause