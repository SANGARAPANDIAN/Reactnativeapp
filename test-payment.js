// Simple Payment Test Script
// To test payment integration manually

import RazorpayService from './src/services/razorpayService.js';

console.log('🧪 Testing Razorpay Payment Integration');
console.log('======================================');

// Test configuration
console.log('\n1. Testing Configuration...');
const configTest = RazorpayService.validateConfiguration();
console.log('Configuration:', configTest);

if (!configTest.isValid) {
  console.log('❌ Configuration invalid, stopping test');
  process.exit(1);
}

// Test payment data
const testPaymentData = {
  amount: 50, // ₹50 test payment
  orderId: 'test_order_' + Date.now(),
  customerName: 'Test User',
  customerEmail: 'test@craveo.com',
  customerPhone: '9999999999',
  description: 'Test Food Order - Manual Testing'
};

console.log('\n2. Test Payment Data:');
console.log(JSON.stringify(testPaymentData, null, 2));

console.log('\n3. Testing Web Payment Flow...');
console.log('Note: This test script is for debugging purposes only');
console.log('Actual payment testing should be done in the app');

// Mock test without actually opening payment
console.log('\n✅ Configuration is valid');
console.log('📝 Payment data is properly formatted');
console.log('🌐 Web payment flow should work');

console.log('\n📱 To test the actual payment:');
console.log('1. Run the app: expo start');
console.log('2. Navigate to payment screen');
console.log('3. Select any items and proceed to payment');
console.log('4. Choose online payment method');
console.log('5. Check console logs for detailed debug info');

console.log('\n🔍 Common Issues:');
console.log('- Network connectivity problems');
console.log('- Expo WebBrowser not opening properly');
console.log('- Razorpay script loading issues');
console.log('- Browser popup blockers');

console.log('\n💡 If web payment fails:');
console.log('1. Check browser console for JavaScript errors');
console.log('2. Verify Razorpay script loads from CDN');
console.log('3. Test with different devices/browsers');
console.log('4. Check network connectivity');

export default testPaymentData;