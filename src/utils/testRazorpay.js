import { Alert } from 'react-native';
import RazorpayService from '../services/razorpayService';
import { generateTransactionId } from './helpers';

export const testRazorpayIntegration = async () => {
  console.log('🧪 Testing Razorpay integration...');
  
  try {
    // Test 1: Create Razorpay order
    const orderData = {
      amount: 100, // ₹100
      receipt: `test_receipt_${generateTransactionId()}`,
      notes: {
        test: 'true',
        purpose: 'integration_test'
      }
    };

    console.log('📝 Testing order creation...');
    const orderResult = await RazorpayService.createRazorpayOrder(orderData);
    
    if (!orderResult.success) {
      throw new Error(`Order creation failed: ${orderResult.error}`);
    }

    console.log('✅ Order created successfully:', orderResult);

    // Test 2: Test payment initiation (without actual payment)
    const paymentData = {
      amount: 100,
      orderId: orderResult.orderId,
      customerName: 'Test User',
      customerEmail: 'test@example.com',
      customerPhone: '9999999999',
      description: 'Test Payment'
    };

    console.log('💳 Testing payment initiation...');
    
    Alert.alert(
      'Razorpay Test',
      'Ready to test Razorpay payment. This will open the Razorpay checkout form.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
          onPress: () => console.log('❌ Test cancelled')
        },
        {
          text: 'Test Payment',
          onPress: async () => {
            try {
              const paymentResult = await RazorpayService.initiatePayment(paymentData);
              
              if (paymentResult.success) {
                Alert.alert(
                  'Payment Test Successful!',
                  `Payment ID: ${paymentResult.paymentId}\nOrder ID: ${paymentResult.orderId}`,
                  [{ text: 'OK' }]
                );
              } else {
                Alert.alert(
                  'Payment Test Failed',
                  paymentResult.error,
                  [{ text: 'OK' }]
                );
              }
            } catch (error) {
              console.error('❌ Payment test error:', error);
              Alert.alert(
                'Test Error',
                error.message,
                [{ text: 'OK' }]
              );
            }
          }
        }
      ]
    );

    return {
      success: true,
      message: 'Integration test setup complete'
    };

  } catch (error) {
    console.error('❌ Razorpay integration test failed:', error);
    
    Alert.alert(
      'Integration Test Failed',
      error.message,
      [{ text: 'OK' }]
    );
    
    return {
      success: false,
      error: error.message
    };
  }
};

export const logRazorpayConfig = () => {
  console.log('🔍 Razorpay Configuration Check:');
  console.log('- Package: react-native-razorpay');
  console.log('- Key ID:', process.env.RAZORPAY_KEY_ID || 'using constants/razorpay.js');
  console.log('- Environment: Test Mode');
  console.log('- Platform: React Native with Expo');
  console.log('- Architecture: New Architecture Enabled');
};
