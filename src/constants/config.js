// API Configuration - Updated to use billing software backend
export const API_BASE_URL = 'http://localhost:3001/api'; // Updated to match billing software API

// API Endpoints
export const API_ENDPOINTS = {
  // Authentication
  LOGIN: '/auth/login',
  VERIFY_OTP: '/auth/verify-otp',
  LOGOUT: '/auth/logout',
  
  // Menu & Inventory
  GET_MENU: '/menu',
  GET_INVENTORY_STATUS: '/menu/inventory-status',
  UPDATE_DISH_QUANTITY: '/menu/update-quantity',
  
  // Orders
  CREATE_ORDER: '/orders',
  GET_ORDERS: '/orders',
  GET_ORDER_BY_ID: '/orders/:id',
  UPDATE_ORDER_STATUS: '/orders/:id/status',
  
  // Payment
  INITIATE_PAYMENT: '/payments/initiate',
  VERIFY_PAYMENT: '/payments/verify',
  
  // QR Code & Token
  SCAN_QR: '/qr/scan',
  GET_TOKEN_DETAILS: '/qr/token/:tokenNumber',
};

// Order Status
export const ORDER_STATUS = {
  PENDING: 'pending',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
};

// Payment Status
export const PAYMENT_STATUS = {
  PENDING: 'pending',
  SUCCESS: 'success',
  FAILED: 'failed',
};

// Menu Categories (matching Supabase categories - all 10 categories)
export const MENU_CATEGORIES = [
  'Breakfast',
  'Lunch', 
  'Snacks',
  'Drinks',
  'Sweets',
  'Fast Food',
  'Chinese',
  'North Indian',
  'South Indian',
  'Desserts'
];

// UPI Apps for Intent
export const UPI_APPS = [
  {
    name: 'Google Pay',
    package: 'com.google.android.apps.nbu.paisa.user',
    scheme: 'gpay',
  },
  {
    name: 'PhonePe',
    package: 'com.phonepe.app',
    scheme: 'phonepe',
  },
  {
    name: 'Paytm',
    package: 'net.one97.paytm',
    scheme: 'paytm',
  },
  {
    name: 'Amazon Pay',
    package: 'in.amazon.mShop.android.shopping',
    scheme: 'amazonpay',
  },
  {
    name: 'BHIM',
    package: 'in.org.npci.upiapp',
    scheme: 'bhim',
  },
];

// App Configuration
export const APP_CONFIG = {
  DEFAULT_TIMEOUT: 10000, // 10 seconds
  MAX_CART_ITEMS: 50,
  MIN_ORDER_AMOUNT: 1, // Changed from 10 to 1 rupee
  QR_SCAN_TIMEOUT: 30000, // 30 seconds
  TOKEN_DISPLAY_DURATION: 300000, // 5 minutes
};

// Error Messages
export const ERROR_MESSAGES = {
  NETWORK_ERROR: 'Network error. Please check your connection.',
  LOGIN_FAILED: 'Login failed. Please check your credentials.',
  INVENTORY_UNAVAILABLE: 'Some items may be temporarily unavailable. Please check individual dish availability.',
  ITEM_OUT_OF_STOCK: 'This item is currently sold out.',
  PAYMENT_FAILED: 'Payment failed. Please try again.',
  QR_SCAN_FAILED: 'QR code scan failed. Please try again.',
  INVALID_TOKEN: 'Invalid or expired token.',
  ORDER_NOT_FOUND: 'Order not found.',
  BOOKING_CLOSED: 'Booking is currently closed. Please try again later.',
};

// Success Messages
export const SUCCESS_MESSAGES = {
  LOGIN_SUCCESS: 'Login successful!',
  ORDER_PLACED: 'Order placed successfully!',
  PAYMENT_SUCCESS: 'Payment completed successfully!',
  ORDER_DELIVERED: 'Order has been delivered!',
};
