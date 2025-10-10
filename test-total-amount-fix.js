/**
 * Test script to verify total_amount column is being populated correctly
 * Run this to test the fixed order creation
 */

// Import the fixed BillingDBHelper
const { createRequire } = require('module');
const require = createRequire(import.meta.url);

const path = require('path');
process.chdir(path.join(__dirname, 'RestaurantAppClean'));

// Mock environment for testing
global.getDatabaseTimestamp = () => new Date().toISOString();

async function testOrderCreation() {
  try {
    console.log('🧪 Testing order creation with total_amount calculation...');
    
    // Import the BillingDBHelper
    const BillingDBHelper = require('./src/config/supabaseClient.js').default.BillingDBHelper;
    
    // Test data
    const userId = 1; // Test user
    const testOrderItems = [
      {
        dish_id: 1,
        dish_category_id: 1,
        quantity: 2,
        price: 50.00,
        name: 'Test Dish 1',
        orderType: 'dine-in'
      },
      {
        dish_id: 2,
        dish_category_id: 1,
        quantity: 1,
        price: 75.00,
        name: 'Test Dish 2',
        orderType: 'dine-in'
      }
    ];
    
    const expectedTotal = (50.00 * 2) + (75.00 * 1); // 175.00
    
    // Test options with totalAmount provided
    const optionsWithTotal = {
      totalAmount: expectedTotal,
      paymentMethod: 'COD',
      paymentVerified: false
    };
    
    console.log(`📊 Expected total: ${expectedTotal}`);
    console.log('🔧 Testing with provided totalAmount...');
    
    // Create test order
    const result = await BillingDBHelper.createOrder(
      userId, 
      testOrderItems, 
      false, // isParcel
      false, // deliveryRequired
      optionsWithTotal
    );
    
    if (result.data && result.data.order_id) {
      console.log('✅ Order created successfully!');
      console.log(`📦 Order ID: ${result.data.order_id}`);
      console.log(`💰 Total amount set: ${result.data.total_amount}`);
      console.log(`💳 Payment method: ${result.data.payment_method}`);
      
      if (result.data.total_amount === expectedTotal) {
        console.log('✅ Total amount matches expected value!');
      } else {
        console.log(`❌ Total amount mismatch. Expected: ${expectedTotal}, Got: ${result.data.total_amount}`);
      }
    } else {
      console.error('❌ Order creation failed:', result.error);
    }
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.log('ℹ️  This test requires a valid Supabase connection and database.');
    console.log('ℹ️  Run this test only if you want to create actual test orders.');
  }
}

// Note: This is a manual test - only run if you want to create actual test data
console.log('🚨 IMPORTANT: This will create actual test orders in your database!');
console.log('🚨 Uncomment the line below only if you want to run the test:');
console.log('🚨 testOrderCreation();');

// Uncomment to run test:
// testOrderCreation();

module.exports = { testOrderCreation };