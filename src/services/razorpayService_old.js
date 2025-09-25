import { Alert } from 'react-native';
import RazorpayCheckout from 'react-native-razorpay';
import { RAZORPAY_KEY_ID, COMPANY_NAME, CURRENCY } from '../constants/razorpay';
import { generateTransactionId } from '../utils/helpers';

export class RazorpayService {
  static async initiatePayment(paymentData) {
    const {
      amount, // Amount in rupees
      orderId,
      customerName = 'Customer',
      customerEmail = '',
      customerPhone = '',
      description = 'Food Order Payment',
    } = paymentData;

    try {
      console.log('🚀 Initiating native Razorpay payment for amount:', amount);
      console.log('🔑 Using test key:', RAZORPAY_KEY_ID);
      
      const options = {
        description: description,
        image: 'https://i.imgur.com/3g7nmJC.png', // Your app logo URL
        currency: CURRENCY,
        key: RAZORPAY_KEY_ID,
        amount: Math.round(amount * 100), // Convert to paise
        name: COMPANY_NAME,
        order_id: orderId,
        prefill: {
          email: customerEmail,
          contact: customerPhone,
          name: customerName
        },
        theme: {
          color: '#FF6B35'
        }
      };

      console.log('💰 Payment options:', options);

      // Open native Razorpay checkout
      const data = await RazorpayCheckout.open(options);
      
      console.log('✅ Payment successful:', data);
      
      return {
        success: true,
        paymentId: data.razorpay_payment_id,
        orderId: data.razorpay_order_id || orderId,
        signature: data.razorpay_signature,
        data: data,
      };
      
    } catch (error) {
      console.error('❌ Razorpay payment error:', error);
      
      // Handle different error types
      if (error.code === 'Cancelled') {
        return {
          success: false,
          error: 'Payment was cancelled by user',
          code: 'PAYMENT_CANCELLED',
          data: error,
        };
      } else if (error.code === 'NetworkError') {
        return {
          success: false,
          error: 'Network error. Please check your internet connection.',
          code: 'NETWORK_ERROR',
          data: error,
        };
      } else {
        return {
          success: false,
          error: error.description || error.message || 'Payment failed',
          code: error.code || 'PAYMENT_FAILED',
          data: error,
        };
      }
    }
  }

    try {
      console.log('🚀 Initiating native Razorpay payment for amount:', amount);
      console.log('🔑 Using test key:', RAZORPAY_KEY_ID);
      
      const options = {
        description: description,
        image: 'https://your-logo-url.com/logo.png', // Your company logo
        currency: CURRENCY,
        key: RAZORPAY_KEY_ID,
        amount: Math.round(amount * 100), // Convert to paise
        name: COMPANY_NAME,
        order_id: orderId,
        prefill: {
          email: customerEmail,
          contact: customerPhone,
          name: customerName
        },
        theme: {
          color: '#FF6B35'
        }
      };

      console.log('💰 Payment options for Razorpay:', {
        amount: options.amount,
        currency: options.currency,
        orderId: options.order_id,
        key: options.key.substring(0, 10) + '...' // Log partial key for security
      });

      // Open native Razorpay checkout
      const data = await RazorpayCheckout.open(options);
      
      console.log('✅ Payment successful:', data);
      
      return {
        success: true,
        paymentId: data.razorpay_payment_id,
        orderId: data.razorpay_order_id || orderId,
        signature: data.razorpay_signature,
        data: data,
      };
      
    } catch (error) {
      console.error('❌ Razorpay payment error:', error);
      
      // Handle specific error codes from Razorpay
      if (error.code === 'payment_cancelled') {
        return {
          success: false,
          error: 'Payment was cancelled by user',
          code: 'PAYMENT_CANCELLED',
          data: error,
        };
      } else if (error.code === 'network_error') {
        return {
          success: false,
          error: 'Network error. Please check your internet connection.',
          code: 'NETWORK_ERROR',
          data: error,
        };
      } else {
        return {
          success: false,
          error: error.description || error.message || 'Payment failed',
          code: error.code || 'PAYMENT_FAILED',
          data: error,
        };
      }
    }
  }

  static async createRazorpayOrder(orderData) {
    const {
      amount,
      receipt,
      notes = {},
    } = orderData;

    try {
      // For test mode, we'll generate a mock order ID
      // In production, this should call your backend API to create actual Razorpay order
      const orderId = `order_${generateTransactionId()}`;
      
      console.log('📝 Created test Razorpay order:', orderId);
      
      return {
        success: true,
        orderId,
        amount: Math.round(amount * 100), // Convert to paise
        currency: CURRENCY,
        receipt,
        notes,
      };
    } catch (error) {
      console.error('❌ Failed to create Razorpay order:', error);
      return {
        success: false,
        error: error.message || 'Failed to create order',
      };
    }
  }

  static formatAmount(amount) {
    return Math.round(amount * 100); // Convert rupees to paise
  }

  static parseAmount(amountInPaise) {
    return amountInPaise / 100; // Convert paise to rupees
  }
}

export default RazorpayService;
