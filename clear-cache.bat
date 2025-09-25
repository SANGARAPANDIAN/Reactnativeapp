@echo off
echo 🔄 Clearing React Native cache and restarting...

echo 📱 Stopping Metro bundler...
taskkill /f /im node.exe >nul 2>&1

echo 🧹 Clearing Metro cache...
npx react-native start --reset-cache

echo ✅ Cache cleared! Metro bundler restarted with clean cache.
echo 🎯 The loginMode error should now be resolved.

pause
