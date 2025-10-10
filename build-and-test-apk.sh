#!/bin/bash
# APK Build and Payment Test Script

echo "🔧 Building APK with Razorpay Native Module"
echo "==========================================="

echo "📱 Building Android APK..."
echo "This will include the native react-native-razorpay module"

# Clean previous builds
echo "🧹 Cleaning previous builds..."
rm -rf android/app/build/

# Build APK
echo "🔨 Building APK..."
cd android
./gradlew assembleDebug

if [ $? -eq 0 ]; then
    echo "✅ APK Build Successful!"
    echo "📱 APK Location: android/app/build/outputs/apk/debug/app-debug.apk"
    
    echo ""
    echo "🧪 Testing Instructions:"
    echo "======================="
    echo "1. Install the APK on your device:"
    echo "   adb install android/app/build/outputs/apk/debug/app-debug.apk"
    echo ""
    echo "2. Test Payment Flow:"
    echo "   - Open the app"
    echo "   - Add items to cart"
    echo "   - Go to payment screen"
    echo "   - Select 'Online Payment'"
    echo "   - Native Razorpay should open (not browser)"
    echo ""
    echo "3. Test Cards (TEST mode):"
    echo "   - Success: 4111 1111 1111 1111"
    echo "   - Failure: 4000 0000 0000 0002"
    echo "   - Any CVV/Expiry works"
    echo ""
    echo "4. Debug Logs:"
    echo "   - Connect device to computer"
    echo "   - Run: adb logcat | grep -i razorpay"
    echo "   - Check for payment success/failure logs"
    echo ""
    echo "🔍 Expected Behavior with APK:"
    echo "- Native Razorpay popup should appear"
    echo "- No browser should open"
    echo "- Better user experience than web flow"
    echo "- Automatic handling of payment callbacks"
    
else
    echo "❌ APK Build Failed!"
    echo "Check the error messages above"
    echo ""
    echo "🔧 Common Build Issues:"
    echo "- Missing Android SDK"
    echo "- Incorrect JAVA_HOME"
    echo "- Network issues downloading dependencies"
    echo "- react-native-razorpay linking issues"
    echo ""
    echo "💡 Troubleshooting:"
    echo "1. Clean build: ./gradlew clean"
    echo "2. Check react-native-razorpay installation:"
    echo "   npm list react-native-razorpay"
    echo "3. Verify auto-linking is working"
fi