import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
} from 'react-native';
import {
  Text,
  Card,
  Title,
  Button,
  Divider,
  List,
} from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  createOrderStart,
  createOrderSuccess,
  createOrderFailure,
  setPaymentStatus,
} from '../redux/slices/orderSlice';
import { clearCart } from '../redux/slices/cartSlice';
import { refreshUserData } from '../redux/slices/authSlice';
import { useToast } from '../contexts/ToastContext';
import { orderAPI, paymentAPI } from '../services/api';
import { BillingDBHelper } from '../config/supabaseClient';
import UPIPaymentService from '../services/upiPayment';
import RazorpayService from '../services/razorpayService';
import SimplePaymentService from '../services/simplePaymentService';
import secureTimeService from '../services/secureTimeService';
import { RAZORPAY_KEY_ID, CURRENCY, COMPANY_NAME } from '../constants/razorpay';
import { formatCurrency, generateTransactionId, generateTokenNumber } from '../utils/helpers';
import { isAfter530PMIST } from '../utils/timezoneUtils';
import { colors, spacing, fontSize } from '../constants/theme';
import { UPI_APPS, PAYMENT_STATUS } from '../constants/config';
import PaymentVerificationAnimation from '../components/PaymentVerificationAnimation';

import { menuAPI } from '../services/api';
import quantitySyncService from '../services/quantitySyncService';

// Stock validation utility
const validateCartStock = async (orderItems) => {
  try {
    console.log('🔍 Validating stock for', orderItems.length, 'items...');
    
    // Get current menu data
    const menuResponse = await menuAPI.getDishes();
    if (!menuResponse.success || !menuResponse.data) {
      return { valid: false, error: 'Unable to fetch current menu data' };
    }
    
    const currentDishes = menuResponse.data;
    const stockIssues = [];
    
    // Check each cart item against current stock
    for (const orderItem of orderItems) {
      const dishId = orderItem.dish?.dish_id || orderItem.dish_id || orderItem.id;
      const requiredQuantity = orderItem.quantity || 1;
      const dishName = orderItem.dish?.name || orderItem.name;
      
      // Find current stock for this dish
      const currentDish = currentDishes.find(dish => dish.dish_id === dishId);
      if (!currentDish) {
        stockIssues.push({
          name: dishName,
          issue: 'not_found',
          available: 0,
          required: requiredQuantity
        });
        continue;
      }
      
      const availableStock = currentDish.quantity || 0;
      if (availableStock < requiredQuantity) {
        stockIssues.push({
          name: dishName,
          issue: 'insufficient',
          available: availableStock,
          required: requiredQuantity
        });
      }
    }
    
    if (stockIssues.length > 0) {
      console.warn('⚠️ Stock validation failed:', stockIssues);
      return { 
        valid: false, 
        stockIssues,
        error: `Stock issues found with ${stockIssues.length} item(s)`
      };
    }
    
    console.log('✅ Stock validation passed for all items');
    return { valid: true };
    
  } catch (error) {
    console.error('❌ Stock validation error:', error);
    return { valid: false, error: 'Failed to validate stock: ' + error.message };
  }
};

const PaymentScreen = ({ navigation, route }) => {
  // Safely extract params with fallbacks
  const { 
    orderItems = [], 
    totalAmount = 0, 
    estimatedTime = 0,
    serverTime = null,
    codEnabled = false,
    extraCharges = {}
  } = route?.params || {};
  
  // Validate that orderItems is an array and has proper structure
  const validatedOrderItems = Array.isArray(orderItems) 
    ? orderItems.filter(item => item && (item.dish || item.name) && item.quantity)
    : [];

  // Debug logging to understand the data structure
  console.log('🎯 PaymentScreen received params:', {
    orderItemsLength: orderItems?.length,
    validatedItemsLength: validatedOrderItems.length,
    totalAmount,
    firstItem: validatedOrderItems[0] ? {
      dish_id: validatedOrderItems[0].dish?.dish_id || validatedOrderItems[0].dish_id || validatedOrderItems[0].id,
      dish_category_id: validatedOrderItems[0].dish?.dish_category_id || validatedOrderItems[0].dish?.category_id || validatedOrderItems[0].dish_category_id,
      category: validatedOrderItems[0].dish?.category,
      name: validatedOrderItems[0].dish?.name || validatedOrderItems[0].name,
      fullStructure: validatedOrderItems[0]
    } : 'No items'
  });
  
  console.log('🔍 PaymentScreen - Debug info:', {
    estimatedTime,
    firstItem: orderItems?.[0],
    firstValidItem: validatedOrderItems?.[0],
    firstItemStructure: orderItems?.[0] ? {
      hasQuantity: 'quantity' in orderItems[0],
      hasDish: 'dish' in orderItems[0],
      dishStructure: orderItems[0].dish ? Object.keys(orderItems[0].dish) : 'dish is undefined',
      itemKeys: Object.keys(orderItems[0])
    } : 'no first item'
  });

  // If no valid items, navigate back with error
  if (validatedOrderItems.length === 0) {
    showError('Invalid cart data. Please try again.');
    setTimeout(() => {
      navigation.goBack();
    }, 2000);
  }
  
  // Calculate automatic parcel charges for Girls Hosteller after 5:30 PM
  const calculateTotalWithParcelCharges = () => {
    const { user } = useSelector(state => state.auth);
    let baseTotal = totalAmount;
    let parcelCharges = 0;
    let isParcelModeActive = false;
    
    // Check if Girls Hosteller and after 5:30 PM
    if (user?.user_type === 3) {
      const now = new Date();
      const utcTime = now.getTime() + (now.getTimezoneOffset() * 60000);
      const istOffset = 5.5; // IST is UTC+5:30
      const istTime = new Date(utcTime + (istOffset * 3600000));
      
      const currentHour = istTime.getHours();
      const currentMinute = istTime.getMinutes();
      const isAfter530PM = currentHour > 17 || (currentHour === 17 && currentMinute >= 30);
      
      if (isAfter530PM) {
        isParcelModeActive = true;
        // Calculate ₹5 per item
        const totalItems = validatedOrderItems.reduce((sum, item) => sum + item.quantity, 0);
        parcelCharges = totalItems * 5;
        console.log(`📦 Auto-parcel charges for Girls Hosteller: ₹${parcelCharges} (${totalItems} items × ₹5)`);
      }
    }
    
    return {
      baseTotal,
      parcelCharges,
      finalTotal: baseTotal + parcelCharges,
      isParcelModeActive
    };
  };
  
  const { baseTotal, parcelCharges, finalTotal, isParcelModeActive } = calculateTotalWithParcelCharges();
  
  const [availableUPIApps, setAvailableUPIApps] = useState([]);
  const [selectedUPIApp, setSelectedUPIApp] = useState(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('razorpay'); // Default to razorpay
  const [loading, setLoading] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [codEligible, setCodEligible] = useState(false);


  const dispatch = useDispatch();
  const { user, token } = useSelector(state => state.auth);
  const { paymentStatus } = useSelector(state => state.orders);
  const { showSuccess, showError } = useToast();

  // Activate ultra-fast sync during payment processing
  useEffect(() => {
    if (processingPayment) {
      console.log('💳 Payment processing started - activating checkout sync');
      quantitySyncService.activateCheckoutSync();
    } else {
      console.log('💳 Payment processing ended - returning to normal sync');
      quantitySyncService.activateNormalSync();
    }
    
    return () => {
      // Cleanup - return to normal sync when component unmounts
      quantitySyncService.activateNormalSync();
    };
  }, [processingPayment]);

  // Check COD eligibility using secure time service (consistent with CartScreen)
  const checkCODEligibility = async () => {
    console.log('🔍 PaymentScreen COD eligibility check - User data:', {
      user: user,
      userType: user?.user_type,
      token: token ? 'Present' : 'Missing',
      userId: user?.user_id || user?.id,
      isAuthenticated: user ? 'Yes' : 'No'
    });
    
    // If user exists but user_type is missing, try to refresh user data
    if (user && typeof user.user_type === 'undefined') {
      console.log('🔄 PaymentScreen: User data missing user_type, refreshing user data...');
      try {
        await dispatch(refreshUserData()).unwrap();
        console.log('✅ PaymentScreen: User data refreshed successfully');
        // Re-run the check with updated user data
        setTimeout(() => checkCODEligibility(), 1000);
        return;
      } catch (error) {
        console.error('❌ PaymentScreen: Failed to refresh user data:', error);
      }
    }
    
    if (!user) {
      console.log('🚫 PaymentScreen: No user data available');
      setCodEligible(false);
      return false;
    }
    
    if (user.user_type !== 3) {
      console.log('🚫 PaymentScreen: COD not available for user type:', user?.user_type, '(Only available for Girls Hosteller - type 3)');
      setCodEligible(false);
      return false;
    }

    try {
      const isCODAllowed = await secureTimeService.isCODEnabled(user.user_type);
      setCodEligible(isCODAllowed);
      
      console.log('🔒 PaymentScreen COD check:', {
        userType: user.user_type,
        userTypeName: user.user_type === 3 ? 'Girls Hosteller' : user.user_type === 2 ? 'Boys Hosteller' : 'Day Scholar',
        codAllowed: isCODAllowed,
        timeCheck: 'Server-based (secure)'
      });
      
      return isCODAllowed;
    } catch (error) {
      console.error('❌ PaymentScreen COD check failed:', error);
      setCodEligible(false);
      return false;
    }
  };

  useEffect(() => {
    checkAvailableUPIApps();
    
    // Use COD eligibility passed from CartScreen (already calculated with server time)
    console.log('🔒 PaymentScreen using COD eligibility from CartScreen:', {
      userType: user?.user_type,
      codEnabled,
      serverTime,
      timeCheck: 'Pre-calculated in CartScreen (secure)'
    });
    
    setCodEligible(codEnabled);
    
    // Set default payment method based on COD availability
    if (codEnabled && user?.user_type === 3) {
      setSelectedPaymentMethod('cod');
    } else {
      setSelectedPaymentMethod('razorpay');
    }
  }, [user, codEnabled]);

  const checkAvailableUPIApps = async () => {
    try {
      const apps = await UPIPaymentService.getAvailableUPIApps();
      // Filter out invalid apps that don't have required properties
      const validApps = Array.isArray(apps) ? apps.filter(app => app && app.name && app.package) : [];
      console.log('📱 UPI Apps found:', { total: apps?.length || 0, valid: validApps.length });
      setAvailableUPIApps(validApps);
      if (validApps.length > 0) {
        setSelectedUPIApp(validApps[0]); // Select first available valid app by default
      }
    } catch (error) {
      console.log('Error checking UPI apps:', error);
      setAvailableUPIApps([]); // Set empty array on error
    }
  };

  const handlePayment = async () => {
    console.log('🎯 handlePayment called with method:', selectedPaymentMethod);
    
    if (selectedPaymentMethod === 'cod') {
      console.log('💰 Calling handleCODPayment');
      await handleCODPayment();
    } else if (selectedPaymentMethod === 'razorpay') {
      console.log('💳 Calling handleRazorpayPayment');
      await handleRazorpayPayment();
    } else {
      console.log('📱 Calling handleUPIPayment');
      await handleUPIPayment();
    }
  };

  // Handle COD payment (Cash on Delivery)
  const handleCODPayment = async () => {
    setLoading(true);
    setProcessingPayment(true);
    
    try {
      // Pre-checkout stock validation
      console.log('🔍 Validating stock before COD payment...');
      const stockValidation = await validateCartStock(validatedOrderItems);
      
      if (!stockValidation.valid) {
        if (stockValidation.stockIssues) {
          const issueMessages = stockValidation.stockIssues.map(issue => {
            if (issue.issue === 'not_found') {
              return `"${issue.name}" is no longer available`;
            } else {
              return `"${issue.name}": only ${issue.available} available, you need ${issue.required}`;
            }
          });
          
          const detailedMessage = `Stock Issues:\n${issueMessages.join('\n')}\n\nPlease refresh the menu and adjust your cart.`;
          showError(detailedMessage);
        } else {
          showError(stockValidation.error || 'Stock validation failed');
        }
        return;
      }
      // Step 1: Create order in backend with COD flag
      const transactionId = generateTransactionId();
      
      const orderItemsForAPI = validatedOrderItems.map((item, index) => {
        console.log(`📝 COD - Processing cart item ${index}:`, {
          id: item.id,
          name: item.name,
          category: item.category,
          categoryType: typeof item.category,
          categoryId: item.category?.dish_category_id || item.category?.id,
          orderType: item.orderType || 'dine-in',
          fullItem: item
        });
        
        return {
          dish_id: item.id || item.dish?.dish_id || item.dish_id, // item.id is the main field in RestaurantAppClean
          dish_category_id: item.category?.dish_category_id || item.category?.id || item.dish?.dish_category_id || item.dish?.category_id || item.dish_category_id,
          quantity: item.quantity,
          price: item.price || item.dish?.price,
          orderType: item.orderType || 'dine-in', // Include the order type (dine-in or parcel)
        };
      });

      console.log('📝 COD payment - Order items for API:', orderItemsForAPI);
      console.log('📝 COD payment - Original cart items:', validatedOrderItems.map(item => ({
        id: item.id,
        category_id: item.category?.dish_category_id || item.category?.id,
        category_name: item.category?.dish_category_name || item.category?.name,
        name: item.name,
        price: item.price
      })));

      const userId = user?.user_id || user?.id;
      console.log('👤 COD payment - Using user ID:', userId);
      
      if (!userId) {
        throw new Error('User not authenticated. Please login again.');
      }
      
      const options = {
        isParcel: isParcelModeActive, // Use automatic parcel setting
        deliveryRequired: false,
        transactionId,
        totalAmount: finalTotal, // Use finalTotal which includes parcel charges
        estimatedTime,
        paymentMethod: 'COD',
        COD: true, // Set COD flag
      };

      dispatch(createOrderStart());
      console.log('📞 Creating COD order - API call details:', {
        userId,
        orderItemsForAPI,
        options,
        userType: user?.user_type
      });
      
      const orderResponse = await orderAPI.createOrder(userId, orderItemsForAPI, options);
      
      console.log('📦 COD Order API Response:', {
        success: orderResponse?.success,
        data: orderResponse?.data,
        message: orderResponse?.message,
        hasOrderId: !!orderResponse?.data?.order_id
      });
      
      if (!orderResponse.success) {
        console.error('❌ COD Order creation failed:', orderResponse);
        throw new Error(orderResponse.message || 'Failed to create order');
      }
      
      if (!orderResponse.data?.order_id) {
        console.error('❌ COD Order created but no order_id returned:', orderResponse.data);
        throw new Error('Order created but no order ID returned');
      }
      
      console.log('✅ COD Order created successfully with ID:', orderResponse.data.order_id);

      // Step 2: Update payment status in database
      try {
        // Get user type for proper COD handling (3 = Girls Hosteller)
        const userType = user?.user_type || 1; // Default to Day Scholar
        await BillingDBHelper.updatePaymentStatus(orderResponse.data.order_id, 'cod', null, userType);
        console.log('✅ Payment status updated to COD with user type:', userType);
      } catch (statusError) {
        console.warn('⚠️ Failed to update payment status:', statusError);
        // Continue with success flow
      }

      // Note: Stock has already been atomically reserved and reduced during order creation
      console.log('✅ Stock quantities were atomically reduced during order creation - no additional reduction needed');

      // Order successful
      dispatch(setPaymentStatus(PAYMENT_STATUS.SUCCESS));
      dispatch(createOrderSuccess(orderResponse.data));
      dispatch(clearCart());
      
      // COD success - show toast and redirect immediately  
      const orderNumber = orderResponse.data.order_id || 'N/A';
      const successMessage = `🎉 COD Order Confirmed! Order #${orderNumber} - Pay in cash when collecting your order`;
      
      // Show success toast notification
      showSuccess(successMessage);
      
      // Navigate directly to Orders page
      setTimeout(() => {
        navigation.reset({
          index: 0,
          routes: [
            { 
              name: 'Main', 
              params: { 
                screen: 'Orders'
              } 
            }
          ],
        });
      }, 1000); // Reduced delay for better UX

    } catch (error) {
      console.error('COD payment error:', error);
      dispatch(createOrderFailure(error.message));
      dispatch(setPaymentStatus(PAYMENT_STATUS.FAILED));
      
      // User-friendly error messages for COD
      let userMessage = 'Order placement failed. Please try again.';
      
      if (error.message?.toLowerCase().includes('not authenticated') || 
          error.message?.toLowerCase().includes('login')) {
        userMessage = 'Please login again to place your order.';
      } else if (error.message?.toLowerCase().includes('insufficient stock')) {
        userMessage = '⚠️ Some items in your cart are no longer available in the requested quantity. Returning to menu to refresh...';
        // Auto-navigate back to menu to refresh
        setTimeout(() => {
          navigation.navigate('Menu');
        }, 3000);
      } else if (error.message?.toLowerCase().includes('stock changed') || 
                 error.message?.toLowerCase().includes('concurrent') ||
                 error.message?.toLowerCase().includes('simultaneously')) {
        userMessage = '⚡ Another customer ordered these items at the same time. Returning to menu to refresh...';
        // Auto-navigate back to menu to refresh
        setTimeout(() => {
          navigation.navigate('Menu');
        }, 3000);
      } else if (error.message?.toLowerCase().includes('not available') || 
                 error.message?.toLowerCase().includes('stock') ||
                 error.message?.toLowerCase().includes('out of stock')) {
        userMessage = '❌ Some items are out of stock. Returning to menu to refresh...';
        // Auto-navigate back to menu to refresh
        setTimeout(() => {
          navigation.navigate('Menu');
        }, 3000);
      } else if (error.message?.toLowerCase().includes('network') || 
                 error.message?.toLowerCase().includes('connection')) {
        userMessage = 'Network error. Please check your connection and try again.';
      } else if (error.message?.toLowerCase().includes('time') || 
                 error.message?.toLowerCase().includes('hours')) {
        userMessage = 'Order placement is not available at this time.';
      }
      
      showError(userMessage);
    } finally {
      setLoading(false);
      setProcessingPayment(false);
    }
  };

  const handleRazorpayPayment = async () => {
    console.log('🚀 Starting Razorpay payment process...');
    setLoading(true);
    setProcessingPayment(true);
    
    let orderResponse = null; // Track order creation for stock restoration
    
    try {
      // Pre-checkout stock validation
      console.log('🔍 Validating stock before Razorpay payment...');
      const stockValidation = await validateCartStock(validatedOrderItems);
      
      if (!stockValidation.valid) {
        if (stockValidation.stockIssues) {
          const issueMessages = stockValidation.stockIssues.map(issue => {
            if (issue.issue === 'not_found') {
              return `"${issue.name}" is no longer available`;
            } else {
              return `"${issue.name}": only ${issue.available} available, you need ${issue.required}`;
            }
          });
          
          const detailedMessage = `Stock Issues:\n${issueMessages.join('\n')}\n\nPlease refresh the menu and adjust your cart.`;
          showError(detailedMessage);
        } else {
          showError(stockValidation.error || 'Stock validation failed');
        }
        return;
      }
      // Step 1: Create order in backend
      const transactionId = generateTransactionId();
      console.log('💳 Generated transaction ID:', transactionId);
      
      // Prepare order items in the correct format for the API
      const orderItemsForAPI = validatedOrderItems.map((item, index) => {
        console.log(`📝 Razorpay - Processing cart item ${index}:`, {
          id: item.id,
          name: item.name,
          category: item.category,
          categoryType: typeof item.category,
          categoryId: item.category?.dish_category_id || item.category?.id,
          orderType: item.orderType || 'dine-in',
          fullItem: item
        });
        
        return {
          dish_id: item.id || item.dish?.dish_id || item.dish_id, // item.id is the main field in RestaurantAppClean
          dish_category_id: item.category?.dish_category_id || item.category?.id || item.dish?.dish_category_id || item.dish?.category_id || item.dish_category_id,
          quantity: item.quantity,
          price: item.price || item.dish?.price,
          orderType: item.orderType || 'dine-in', // Include the order type (dine-in or parcel)
        };
      });

      console.log('📝 Razorpay payment - Order items for API:', orderItemsForAPI);

      const userId = user?.user_id || user?.id;
      console.log('👤 User data:', user);
      console.log('👤 Using user ID:', userId);
      
      if (!userId) {
        throw new Error('User not authenticated. Please login again.');
      }
      
      const options = {
        isParcel: isParcelModeActive, // Use automatic parcel setting
        deliveryRequired: false,
        transactionId,
        totalAmount: finalTotal, // Use finalTotal which includes parcel charges
        estimatedTime,
        paymentMethod: 'Razorpay',
        COD: false,
      };

      console.log('👤 User ID:', userId);
      console.log('⚙️ Options:', options);

      dispatch(createOrderStart());
      console.log('📞 Creating order via API...');
      orderResponse = await orderAPI.createOrder(userId, orderItemsForAPI, options);
      
      console.log('📦 Order response:', orderResponse);
      
      if (!orderResponse.success) {
        throw new Error(orderResponse.message || 'Failed to create order');
      }

      // Step 2: Launch Razorpay payment directly (simplified flow)
      const paymentData = {
        amount: finalTotal,
        orderId: orderResponse.data.order_id,
        customerName: user?.username || user?.name || 'Customer',
        customerEmail: user?.email || '',
        customerPhone: user?.phone || user?.mobile || '',
        description: `Food Order #${orderResponse.data.order_id} - ${orderItems.length} items`,
      };

      console.log('🚀 Launching Razorpay payment with data:', paymentData);
      
      // Validate Razorpay configuration before payment
      const configValidation = RazorpayService.validateConfiguration();
      console.log('🔍 Configuration validation:', configValidation);
      
      if (!configValidation.isValid) {
        throw new Error('Razorpay configuration is invalid. Please check constants/razorpay.js');
      }
      
      // Show debug toast to track payment initiation
      showSuccess(`Initiating ${configValidation.mode} Razorpay payment... Check console for details`);
      
      const razorpayResult = await RazorpayService.initiatePayment(paymentData);

      console.log('✅ Razorpay payment result:', JSON.stringify(razorpayResult, null, 2));
      
      // Show result in toast for immediate feedback
      if (razorpayResult.success) {
        showSuccess(`Payment successful! ID: ${razorpayResult.paymentId || 'N/A'}`);
      } else {
        showError(`Payment failed: ${razorpayResult.error || 'Unknown error'} (Code: ${razorpayResult.code || 'N/A'})`);
      }

      if (razorpayResult.success) {
        // Step 4: Update payment status in database with transaction ID
        try {
          const userType = user?.user_type || 1; // Default to Day Scholar
          const transactionIdToSave = razorpayResult.paymentId || razorpayResult.data?.razorpay_payment_id || transactionId;
          
          console.log('🔄 Updating payment status with:', {
            orderId: orderResponse.data.order_id,
            paymentStatus: 'success',
            transactionId: transactionIdToSave,
            userType,
            razorpayResult
          });
          
          const updateResult = await BillingDBHelper.updatePaymentStatus(
            orderResponse.data.order_id, 
            'success', 
            transactionIdToSave,
            userType
          );
          
          console.log('✅ Payment status update result:', updateResult);
          
          if (!updateResult.success) {
            console.error('❌ Payment status update failed:', updateResult.error);
            // Still continue with success flow, but log the error
          }
          
        } catch (statusError) {
          console.error('❌ Failed to update payment status:', statusError);
          // Continue with success flow
        }

        // Note: Stock has already been atomically reserved and reduced during order creation
        console.log('✅ Stock quantities were atomically reduced during order creation - no additional reduction needed');

        // Payment successful
        dispatch(setPaymentStatus(PAYMENT_STATUS.SUCCESS));
        dispatch(createOrderSuccess(orderResponse.data));
        dispatch(clearCart());
        
        showSuccess('Payment successful! Your order has been placed.');
        
        setTimeout(() => {
          navigation.reset({
            index: 0,
            routes: [{ name: 'Main', params: { screen: 'Orders' } }],
          });
        }, 2000);
      } else {
        // Payment failed - update status in database and restore stock
        try {
          const userType = user?.user_type || 1; // Default to Day Scholar
          await BillingDBHelper.updatePaymentStatus(
            orderResponse.data.order_id, 
            'failed',
            null,
            userType
          );
          console.log('✅ Payment status updated to failed');
          
          // CRITICAL FIX: Restore stock for failed payment
          console.log('🔄 Restoring stock for failed payment...');
          const stockReleaseResult = await BillingDBHelper.releaseStockForFailedOrder(orderResponse.data.order_id);
          if (stockReleaseResult.success) {
            console.log('✅ Stock successfully restored for failed payment');
            showInfo('Payment failed. Item quantities have been restored.');
          } else {
            console.error('❌ Failed to restore stock:', stockReleaseResult.error);
            showError('Payment failed and stock restoration encountered an issue. Please contact support.');
          }
        } catch (statusError) {
          console.warn('⚠️ Failed to update payment status or restore stock:', statusError);
        }
        
        throw new Error(razorpayResult.error || 'Razorpay payment failed');
      }

    } catch (error) {
      console.error('Razorpay payment error:', error);
      console.error('Razorpay error details:', JSON.stringify(error, null, 2));
      console.error('Razorpay error stack:', error.stack);
      
      // CRITICAL: If order was created but payment failed, restore stock
      if (orderResponse && orderResponse.success && orderResponse.data?.order_id) {
        console.log('🔄 Order was created but payment failed, restoring stock...');
        try {
          const stockReleaseResult = await BillingDBHelper.releaseStockForFailedOrder(orderResponse.data.order_id);
          if (stockReleaseResult.success) {
            console.log('✅ Stock successfully restored for failed payment');
          } else {
            console.error('❌ Failed to restore stock:', stockReleaseResult.error);
          }
        } catch (stockError) {
          console.error('❌ Error during stock restoration:', stockError);
        }
      }
      
      dispatch(createOrderFailure(error.message));
      dispatch(setPaymentStatus(PAYMENT_STATUS.FAILED));
      
      // User-friendly error messages
      let userMessage = 'Payment failed. Please try again.';
      
      if (error.message?.toLowerCase().includes('insufficient stock')) {
        userMessage = '⚠️ Some items in your cart are no longer available in the requested quantity. Returning to menu to refresh...';
        // Auto-navigate back to menu to refresh
        setTimeout(() => {
          navigation.navigate('Menu');
        }, 3000);
      } else if (error.message?.toLowerCase().includes('stock changed') || 
                 error.message?.toLowerCase().includes('concurrent') ||
                 error.message?.toLowerCase().includes('simultaneously')) {
        userMessage = '⚡ Another customer ordered these items at the same time. Returning to menu to refresh...';
        // Auto-navigate back to menu to refresh
        setTimeout(() => {
          navigation.navigate('Menu');
        }, 3000);
      } else if (error.message?.toLowerCase().includes('not available') || 
                 error.message?.toLowerCase().includes('out of stock')) {
        userMessage = '❌ Some items are out of stock. Returning to menu to refresh...';
        // Auto-navigate back to menu to refresh
        setTimeout(() => {
          navigation.navigate('Menu');
        }, 3000);
      } else if (error.message?.toLowerCase().includes('network') || 
          error.message?.toLowerCase().includes('connection')) {
        userMessage = 'Network error. Please check your connection and try again.';
      } else if (error.message?.toLowerCase().includes('cancelled') || 
                 error.message?.toLowerCase().includes('canceled')) {
        userMessage = 'Payment was cancelled. You can try again.';
      } else if (error.message?.toLowerCase().includes('insufficient') || 
                 error.message?.toLowerCase().includes('balance')) {
        userMessage = 'Insufficient balance. Please check your account.';
      } else if (error.message?.toLowerCase().includes('expired') || 
                 error.message?.toLowerCase().includes('timeout')) {
        userMessage = 'Payment session expired. Please try again.';
      }
      
      showError(userMessage);
    } finally {
      setLoading(false);
      setProcessingPayment(false);
    }
  };

  const handleUPIPayment = async () => {
    if (!selectedUPIApp) {
      showError('Please select a UPI app first');
      return;
    }

    setLoading(true);
    setProcessingPayment(true);
    
    try {
      const paymentData = {
        amount: finalTotal,
        upiId: 'merchant@upi', // This should come from config
        merchantName: COMPANY_NAME,
        transactionId: generateTransactionId(),
        description: `Food Order - ${orderItems.length} items`,
      };

      const result = await UPIPaymentService.initiateUPIPayment(selectedUPIApp, paymentData);
      
      if (result.success) {
        // Handle successful payment
        dispatch(setPaymentStatus(PAYMENT_STATUS.SUCCESS));
        showSuccess('Your order has been placed.');
        setTimeout(() => {
          navigation.reset({
            index: 0,
            routes: [{ name: 'Main', params: { screen: 'Orders' } }],
          });
        }, 2000);
      } else {
        throw new Error(result.error || 'UPI payment failed');
      }
    } catch (error) {
      console.error('UPI Payment Error:', error);
      
      // User-friendly error messages for UPI
      let userMessage = 'UPI payment failed. Please try again.';
      
      if (error.message?.toLowerCase().includes('app not found') || 
          error.message?.toLowerCase().includes('app not installed')) {
        userMessage = 'UPI app not available. Please try a different payment method.';
      } else if (error.message?.toLowerCase().includes('cancelled') || 
                 error.message?.toLowerCase().includes('canceled')) {
        userMessage = 'UPI payment cancelled. You can try again.';
      } else if (error.message?.toLowerCase().includes('network') || 
                 error.message?.toLowerCase().includes('connection')) {
        userMessage = 'Network error. Please check your connection and try again.';
      } else if (error.message?.toLowerCase().includes('timeout')) {
        userMessage = 'UPI request timed out. Please try again.';
      }
      
      showError(userMessage);
    } finally {
      setLoading(false);
      setProcessingPayment(false);
    }
  };

  const renderOrderSummary = () => (
    <Card style={styles.summaryCard}>
      <Card.Content>
        <Title style={styles.cardTitle}>Order Summary</Title>
        
        {validatedOrderItems.map((item, index) => (
          <View key={index} style={styles.itemRow}>
            <View style={styles.itemDetails}>
              <Text style={styles.itemName}>
                {item.dish?.name || item.dish?.dish_name || item.name || 'Unknown Item'}
              </Text>
              <Text style={styles.itemPrice}>
                {formatCurrency(item.dish?.price || item.price)} x {item.quantity}
              </Text>
            </View>
            <Text style={styles.itemTotal}>
              {formatCurrency((item.dish?.price || item.price) * item.quantity)}
            </Text>
          </View>
        ))}
        
        <Divider style={styles.divider} />
        
        {/* Show subtotal if parcel charges are applied */}
        {isParcelModeActive && parcelCharges > 0 && (
          <>
            <View style={styles.subtotalRow}>
              <Text style={styles.subtotalLabel}>Subtotal</Text>
              <Text style={styles.subtotalAmount}>
                {formatCurrency(baseTotal)}
              </Text>
            </View>
            
            <View style={styles.parcelChargesRow}>
              <Text style={styles.parcelChargesLabel}>
                Parcel Charges (Auto-applied after 5:30 PM)
              </Text>
              <Text style={styles.parcelChargesAmount}>
                {formatCurrency(parcelCharges)}
              </Text>
            </View>
            
            <Divider style={styles.divider} />
          </>
        )}
        
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total Amount</Text>
          <Text style={styles.totalAmount}>
            {formatCurrency(finalTotal)}
          </Text>
        </View>
        
        {estimatedTime > 0 && (
          <View style={styles.estimatedTimeRow}>
            <Text style={styles.estimatedTimeText}>
              Estimated Time: {estimatedTime} minutes
            </Text>
          </View>
        )}
      </Card.Content>
    </Card>
  );

  const renderPaymentMethods = () => (
    <Card style={styles.paymentCard}>
      <Card.Content>
        <Title style={styles.cardTitle}>Choose Payment Method</Title>
        
        {/* COD Payment Option - Only for Girls Hosteller after 5:30 PM */}
          {codEligible && user && user.user_type === 3 && (
            <List.Item
              title="Cash on Delivery (COD)"
              description="Pay in cash when you collect your order (Girls Hosteller only - Available after 5:30 PM)"
              left={props => <List.Icon {...props} icon="cash" />}
              right={() => (
                selectedPaymentMethod === 'cod' ? (
                  <List.Icon icon="check-circle" color={colors.primary} />
                ) : null
              )}
              onPress={() => setSelectedPaymentMethod('cod')}
              style={[
                styles.paymentMethodItem,
                selectedPaymentMethod === 'cod' && styles.selectedPaymentMethod
              ]}
            />
          )}
        
        {/* Razorpay Payment Option - Renamed */}
        <List.Item
          title="Pay using UPI apps"
          description="Credit/Debit Card, UPI, Net Banking, Wallets"
          left={props => <List.Icon {...props} icon="credit-card" />}
          right={() => (
            selectedPaymentMethod === 'razorpay' ? (
              <List.Icon icon="check-circle" color={colors.primary} />
            ) : null
          )}
          onPress={() => setSelectedPaymentMethod('razorpay')}
          style={[
            styles.paymentMethodItem,
            selectedPaymentMethod === 'razorpay' && styles.selectedPaymentMethod
          ]}
        />
      </Card.Content>
    </Card>
  );

  const isPaymentDisabled = () => {
    return loading || processingPayment || validatedOrderItems.length === 0;
  };

  const getPaymentButtonText = () => {
    if (processingPayment) return 'Processing...';
    
    switch (selectedPaymentMethod) {
      case 'cod':
        return `Place COD Order - ${formatCurrency(finalTotal)}`;
      case 'razorpay':
        return `Pay ${formatCurrency(finalTotal)}`;
      default:
        return `Pay ${formatCurrency(finalTotal)}`;
    }
  };

  if (loading && !processingPayment) {
    return (
      <View style={styles.loadingContainer}>
        <PaymentVerificationAnimation 
          size={100} 
          showScanningText={true} 
          scanningText="Initializing..." 
        />
        <Text style={styles.loadingText}>Preparing payment...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        {renderOrderSummary()}
        {renderPaymentMethods()}
      </ScrollView>

      <View style={styles.footer}>
        <Button
          mode="contained"
          onPress={handlePayment}
          style={[styles.payButton, isPaymentDisabled() && styles.disabledButton]}
          disabled={isPaymentDisabled()}
          loading={processingPayment}
        >
          {getPaymentButtonText()}
        </Button>
      </View>

      {processingPayment && (
        <View style={styles.processingOverlay}>
          <PaymentVerificationAnimation 
            size={80} 
            showScanningText={true} 
            scanningText="Processing..." 
          />
          <Text style={styles.processingText}>
            {selectedPaymentMethod === 'cod' 
              ? 'Placing your COD order...' 
              : 'Verifying payment details...'}
          </Text>
        </View>
      )}


    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loadingText: {
    marginTop: spacing.md,
    fontSize: fontSize.md,
    color: colors.textSecondary,
  },
  scrollContainer: {
    padding: spacing.md,
  },
  summaryCard: {
    marginBottom: spacing.md,
    elevation: 2,
  },
  paymentCard: {
    marginBottom: spacing.md,
    elevation: 2,
  },
  cardTitle: {
    fontSize: fontSize.lg,
    fontWeight: 'bold',
    marginBottom: spacing.md,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  itemDetails: {
    flex: 1,
  },
  itemName: {
    fontSize: fontSize.md,
    fontWeight: '500',
    marginBottom: spacing.xs,
  },
  itemPrice: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  itemTotal: {
    fontSize: fontSize.md,
    fontWeight: 'bold',
    color: colors.primary,
  },
  divider: {
    marginVertical: spacing.md,
  },
  subtotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: spacing.xs,
  },
  subtotalLabel: {
    fontSize: fontSize.md,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  subtotalAmount: {
    fontSize: fontSize.md,
    fontWeight: '500',
    color: colors.textSecondary,
  },
  parcelChargesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: spacing.xs,
  },
  parcelChargesLabel: {
    fontSize: fontSize.sm,
    color: colors.accent,
    fontWeight: '500',
    flex: 1,
    flexWrap: 'wrap',
  },
  parcelChargesAmount: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.accent,
    marginLeft: spacing.sm,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontSize: fontSize.lg,
    fontWeight: 'bold',
  },
  totalAmount: {
    fontSize: fontSize.xl,
    fontWeight: 'bold',
    color: colors.primary,
  },
  estimatedTimeRow: {
    marginTop: spacing.md,
    alignItems: 'center',
  },
  estimatedTimeText: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    fontStyle: 'italic',
  },
  paymentMethodItem: {
    marginBottom: spacing.sm,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  selectedPaymentMethod: {
    backgroundColor: colors.primary + '10',
    borderColor: colors.primary,
  },
  footer: {
    padding: spacing.md,
    backgroundColor: colors.background,
    elevation: 4,
  },
  payButton: {
    paddingVertical: spacing.sm,
  },
  disabledButton: {
    backgroundColor: colors.disabled,
  },
  processingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  processingText: {
    marginTop: spacing.lg,
    fontSize: fontSize.lg,
    color: colors.white,
    textAlign: 'center',
  },
});

export default PaymentScreen;
