// Debug script to test Razorpay configuration
// Run this with: node debug-razorpay.js

const RAZORPAY_CONFIG = {
  TEST: {
    key_id: 'rzp_test_R9ba3kpFxFVtPy',
    key_secret: 'bniPOipQD4pefMCwoqlVTwYU',
  },
  LIVE: {
    key_id: 'rzp_live_R9eDcXzbFuPD4R',
    key_secret: 'mbpchVkg8jNHwJuoxt3OfMat',
  }
};

// Currently using TEST mode
const RAZORPAY_KEY_ID = RAZORPAY_CONFIG.TEST.key_id;
const RAZORPAY_KEY_SECRET = RAZORPAY_CONFIG.TEST.key_secret;

console.log('🔍 Razorpay Configuration Debug');
console.log('===============================');
console.log(`Key ID: ${RAZORPAY_KEY_ID}`);
console.log(`Mode: ${RAZORPAY_KEY_ID.includes('test') ? 'TEST 🧪' : 'LIVE 🔴'}`);
console.log(`Key Length: ${RAZORPAY_KEY_ID.length}`);
console.log(`Key Format Valid: ${RAZORPAY_KEY_ID.startsWith('rzp_')}`);
console.log(`Company: Craveo`);
console.log(`Currency: INR`);

// Test payload
const testPayload = {
  amount: 100, // ₹100
  orderId: 'order_test_12345',
  customerName: 'Test User',
  customerEmail: 'test@example.com',
  customerPhone: '9999999999',
  description: 'Test Food Order Payment'
};

console.log('\n📝 Test Payment Payload:');
console.log(JSON.stringify(testPayload, null, 2));

console.log('\n💰 Razorpay Options that would be generated:');
const razorpayOptions = {
  description: testPayload.description,
  currency: 'INR',
  key: RAZORPAY_KEY_ID,
  amount: Math.round(testPayload.amount * 100), // Convert to paise
  name: 'Craveo',
  prefill: {
    email: testPayload.customerEmail,
    contact: testPayload.customerPhone,
    name: testPayload.customerName
  },
  theme: {
    color: '#528FF0'
  },
  notes: {
    order_id: testPayload.orderId,
    merchant: 'Craveo'
  }
};

console.log(JSON.stringify(razorpayOptions, null, 2));

console.log('\n✅ Configuration appears valid for TEST mode');
console.log('📱 For APK builds, the payment should work as follows:');
console.log('   1. Native react-native-razorpay module will be linked automatically');
console.log('   2. Razorpay will open as a native popup (not browser)');
console.log('   3. Better user experience and automatic callback handling');
console.log('   4. No network issues with popup blockers');

console.log('\n🔧 Build Instructions:');
console.log('   1. cd android');
console.log('   2. gradlew assembleDebug');
console.log('   3. Install APK: adb install app/build/outputs/apk/debug/app-debug.apk');

console.log('\n🧪 Testing Instructions:');
console.log('   1. Install APK on device');
console.log('   2. Test payment with: 4111 1111 1111 1111');
console.log('   3. Check logs: adb logcat | grep -i razorpay');

if (RAZORPAY_KEY_ID.includes('live')) {
  console.log('\n⚠️  LIVE MODE WARNING:');
  console.log('   - Razorpay account must be activated');
  console.log('   - KYC verification must be complete');
  console.log('   - Payment methods must be enabled');
  console.log('   - Webhook URLs must be configured');
  console.log('   - Settlement account must be set up');
}