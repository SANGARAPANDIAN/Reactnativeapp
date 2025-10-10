// Security Utilities for RestaurantAppClean Client
import CryptoJS from 'crypto-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Configuration
const API_CONFIG = {
  BASE_URL: process.env.REACT_NATIVE_API_BASE_URL || 'http://localhost:3000',
  SIGNING_SECRET: process.env.REACT_NATIVE_REQUEST_SIGNING_SECRET || 'your-request-signing-secret',
  TIMEOUT: 30000 // 30 seconds
};

/**
 * Secure API Service for authenticated requests
 */
class SecureAPIService {
  constructor() {
    this.baseURL = API_CONFIG.BASE_URL;
    this.signingSecret = API_CONFIG.SIGNING_SECRET;
  }

  /**
   * Get stored authentication token
   */
  async getAuthToken() {
    try {
      const token = await AsyncStorage.getItem('auth_token');
      if (!token) {
        throw new Error('No authentication token found');
      }
      return token;
    } catch (error) {
      console.error('Failed to get auth token:', error);
      throw new Error('Authentication required');
    }
  }

  /**
   * Generate request signature for security
   */
  generateSignature(payload, timestamp) {
    try {
      const data = JSON.stringify(payload) + timestamp;
      return CryptoJS.HmacSHA256(data, this.signingSecret).toString();
    } catch (error) {
      console.error('Failed to generate signature:', error);
      throw new Error('Security validation failed');
    }
  }

  /**
   * Make secure API request with authentication and signing
   */
  async makeSecureRequest(endpoint, method = 'GET', data = null, options = {}) {
    try {
      const token = await this.getAuthToken();
      const timestamp = Date.now().toString();
      const url = `${this.baseURL}${endpoint}`;

      // Prepare headers
      const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'X-Request-Timestamp': timestamp,
        ...options.headers
      };

      // Add signature for POST/PUT requests with data
      if (data && ['POST', 'PUT', 'PATCH'].includes(method.toUpperCase())) {
        const signature = this.generateSignature(data, timestamp);
        headers['X-Request-Signature'] = signature;
      }

      // Make request with timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), API_CONFIG.TIMEOUT);

      const response = await fetch(url, {
        method: method.toUpperCase(),
        headers,
        body: data ? JSON.stringify(data) : undefined,
        signal: controller.signal,
        ...options.fetchOptions
      });

      clearTimeout(timeoutId);

      // Handle response
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const error = new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
        error.statusCode = response.status;
        error.code = errorData.code;
        error.details = errorData.details;
        throw error;
      }

      return await response.json();
    } catch (error) {
      if (error.name === 'AbortError') {
        throw new Error('Request timeout: Server is taking too long to respond');
      }
      
      console.error('Secure API request failed:', error);
      throw error;
    }
  }

  /**
   * Create secure order
   */
  async createSecureOrder(orderItems, totalAmount, orderOptions = {}) {
    try {
      console.log('🔒 Creating secure order with validation');

      const payload = {
        orderItems: orderItems.map(item => ({
          dish_id: item.dish?.dish_id || item.dish_id || item.id,
          quantity: item.quantity
        })),
        totalAmount,
        estimatedTime: orderOptions.estimatedTime || 15,
        paymentMethod: orderOptions.paymentMethod || 'COD',
        paymentVerified: orderOptions.paymentVerified || false,
        paymentId: orderOptions.paymentId || null,
        isParcel: orderOptions.isParcel || false,
        deliveryRequired: orderOptions.deliveryRequired || false
      };

      const response = await this.makeSecureRequest('/api/secure/orders/create', 'POST', payload);

      console.log('✅ Secure order created successfully');
      return response;
    } catch (error) {
      console.error('Secure order creation failed:', error);
      
      // Handle specific error codes
      if (error.code === 'STUDENT_PAYMENT_REQUIRED') {
        error.requiresPayment = true;
      } else if (error.code === 'INSUFFICIENT_STOCK') {
        error.stockIssue = true;
      } else if (error.code === 'PRICE_MISMATCH') {
        error.pricingIssue = true;
      }
      
      throw error;
    }
  }

  /**
   * Validate cart before checkout
   */
  async validateCart(cartItems) {
    try {
      console.log('🔍 Validating cart items');

      const payload = {
        items: cartItems.map(item => ({
          dish_id: item.dish?.dish_id || item.dish_id || item.id,
          quantity: item.quantity
        }))
      };

      const response = await this.makeSecureRequest('/api/secure/orders/validate-cart', 'POST', payload);
      
      console.log('✅ Cart validation completed');
      return response;
    } catch (error) {
      console.error('Cart validation failed:', error);
      return {
        success: false,
        data: { valid: false },
        error: error.message
      };
    }
  }

  /**
   * Verify payment for student orders
   */
  async verifyPayment(paymentId, amount) {
    try {
      console.log('💳 Verifying payment');

      const payload = {
        payment_id: paymentId,
        amount
      };

      const response = await this.makeSecureRequest('/api/secure/payments/verify', 'POST', payload);
      
      console.log('✅ Payment verification completed');
      return response;
    } catch (error) {
      console.error('Payment verification failed:', error);
      throw error;
    }
  }

  /**
   * Get user orders securely
   */
  async getUserOrders(userId) {
    try {
      console.log(`📦 Fetching orders for user ${userId}`);

      const response = await this.makeSecureRequest(`/api/secure/orders/user/${userId}`, 'GET');
      
      console.log('✅ Orders fetched successfully');
      return response;
    } catch (error) {
      console.error('Failed to fetch orders:', error);
      throw error;
    }
  }
}

/**
 * Token Management Utilities
 */
class TokenManager {
  static async saveToken(token) {
    try {
      await AsyncStorage.setItem('auth_token', token);
      console.log('✅ Token saved securely');
    } catch (error) {
      console.error('Failed to save token:', error);
      throw new Error('Failed to save authentication token');
    }
  }

  static async getToken() {
    try {
      return await AsyncStorage.getItem('auth_token');
    } catch (error) {
      console.error('Failed to get token:', error);
      return null;
    }
  }

  static async clearToken() {
    try {
      await AsyncStorage.removeItem('auth_token');
      console.log('✅ Token cleared');
    } catch (error) {
      console.error('Failed to clear token:', error);
    }
  }

  static async validateTokenExpiry(token) {
    try {
      if (!token) return false;
      
      // Decode JWT token (basic validation, server will do full validation)
      const payload = JSON.parse(atob(token.split('.')[1]));
      const currentTime = Date.now() / 1000;
      
      return payload.exp > currentTime;
    } catch (error) {
      console.error('Token validation failed:', error);
      return false;
    }
  }
}

/**
 * Error Handler for Security-related Errors
 */
class SecurityErrorHandler {
  static handleError(error, navigation) {
    console.error('Security error:', error);

    switch (error.code) {
      case 'AUTH_TOKEN_MISSING':
      case 'AUTH_TOKEN_INVALID':
      case 'USER_NOT_FOUND':
        // Redirect to login
        TokenManager.clearToken();
        navigation.navigate('Login');
        return 'Please log in to continue';

      case 'ACCOUNT_DEACTIVATED':
        return 'Your account has been deactivated. Please contact support.';

      case 'STUDENT_PAYMENT_REQUIRED':
        return 'Payment verification is required before placing this order.';

      case 'INSUFFICIENT_STOCK':
        return 'Some items are out of stock. Please refresh and try again.';

      case 'PRICE_MISMATCH':
        return 'Pricing has changed. Please refresh your cart and try again.';

      case 'RATE_LIMIT_EXCEEDED':
        return `Too many attempts. Please wait ${error.retryAfter || 15} seconds and try again.`;

      case 'SIGNATURE_INVALID':
      case 'TIMESTAMP_INVALID':
        return 'Security validation failed. Please try again.';

      default:
        return error.message || 'An unexpected error occurred. Please try again.';
    }
  }
}

// Create singleton instance
const secureAPIService = new SecureAPIService();

export {
  secureAPIService,
  TokenManager,
  SecurityErrorHandler
};

export default secureAPIService;