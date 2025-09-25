#!/bin/bash

# Comprehensive OAuth Testing Script - Permanent Solution
# Tests both primary and alternative OAuth methods

echo "🧪 Starting Comprehensive OAuth Testing..."
echo "========================================"

# Test 1: Build and install APK
echo "📱 Step 1: Building fresh APK with permanent solution..."
cd /d/Amenity/Mob_App/RestaurantAppClean
npx eas build --platform android --local --clear-cache
if [ $? -ne 0 ]; then
    echo "❌ APK build failed"
    exit 1
fi

echo "✅ APK build successful"

# Test 2: Install on device
echo "📲 Step 2: Installing APK on device..."
adb install -r $(find . -name "*.apk" -type f | head -1)
if [ $? -ne 0 ]; then
    echo "❌ APK installation failed"
    exit 1
fi

echo "✅ APK installed successfully"

# Test 3: Launch and monitor logs
echo "🔍 Step 3: Launching app and monitoring OAuth flow..."
adb shell am start -n com.restaurant.app/.MainActivity

echo "📋 Monitoring logs for OAuth flow..."
echo "🔍 Looking for:"
echo "   - 'Primary method' vs 'Alternative method' success"
echo "   - Session establishment"
echo "   - Error handling"
echo "   - Permanent solution markers"

# Monitor specific log patterns
adb logcat -c  # Clear logs
timeout 120s adb logcat | grep -E "(Google|OAuth|Session|Primary|Alternative|Permanent)" --line-buffered | while read line; do
    echo "$(date '+%H:%M:%S') | $line"
done

echo ""
echo "🎯 Testing Complete!"
echo "==================="
echo ""
echo "✅ What to verify:"
echo "1. Primary method attempts OAuth with custom scheme"
echo "2. If primary fails, alternative method opens system browser"
echo "3. Session polling works in both methods"
echo "4. Domain validation (@sece.ac.in) enforced"
echo "5. User integration with user_table successful"
echo ""
echo "🚀 The permanent solution handles:"
echo "   - Custom scheme redirects (primary)"
echo "   - System browser fallback (alternative)"
echo "   - Aggressive session polling"
echo "   - Comprehensive error handling"
echo "   - Multi-method authentication flow"
echo ""
echo "📱 Test the authentication flow now!"