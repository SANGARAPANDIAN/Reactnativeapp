export const RAZORPAY_CONFIG = {
  TEST: {
    key_id: 'rzp_test_R9ba3kpFxFVtPy',
    key_secret: 'bniPOipQD4pefMCwoqlVTwYU',
  },
  LIVE: {
    key_id: 'rzp_live_R9eDcXzbFuPD4R',
    key_secret: 'mbpchVkg8jNHwJuoxt3OfMat',
  }
};

// Use test keys for development/testing
export const RAZORPAY_KEY_ID = RAZORPAY_CONFIG.LIVE.key_id;
export const RAZORPAY_KEY_SECRET = RAZORPAY_CONFIG.LIVE.key_secret;

export const CURRENCY = 'INR';
export const COMPANY_NAME = 'Craveo';

// Debug configuration
console.log('🔑 Razorpay Configuration Loaded:');
console.log(`   Key ID: ${RAZORPAY_KEY_ID}`);
console.log(`   Mode: ${RAZORPAY_KEY_ID.includes('test') ? 'TEST 🧪' : 'LIVE 🔴'}`);
console.log(`   Company: ${COMPANY_NAME}`);
console.log(`   Currency: ${CURRENCY}`);

if (RAZORPAY_KEY_ID.includes('test')) {
  console.log('   🧪 TEST MODE: Using test keys to isolate payment issues');
} else {
  console.log('   🔴 LIVE MODE: Real payments will be processed!');
}
