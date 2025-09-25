import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import {
  Text,
  Card,
  Title,
  Button,
  Divider,
  List,
  RadioButton,
  ActivityIndicator,
} from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import {
  createOrderStart,
  createOrderSuccess,
  createOrderFailure,
  setPaymentStatus,
} from '../redux/slices/orderSlice';
import { clearCart } from '../redux/slices/cartSlice';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import PaymentService from '../services/PaymentService';
import { formatCurrency, generateTransactionId, generateTokenNumber } from '../utils/helpers';
import { isAfter530PMIST } from '../utils/timezoneUtils';
import { colors, spacing, fontSize } from '../constants/theme';
import { PAYMENT_STATUS, COMPANY_NAME, CURRENCY } from '../constants/config';

const PaymentScreen = ({ navigation, route }) => {
  // Safely extract params with fallbacks
  const { orderItems = [], totalAmount = 0, estimatedTime = 0 } = route?.params || {};
  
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
  
  const [availableUPIApps, setAvailableUPIApps] = useState([]);
  const [selectedUPIApp, setSelectedUPIApp] = useState(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('razorpay'); // Default to razorpay
  const [loading, setLoading] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);

  const dispatch = useDispatch();
  const { user, token } = useSelector(state => state.auth);
  const { paymentStatus } = useSelector(state => state.orders);
  const { showSuccess, showError } = useToast();

  // Check if COD should be enabled (only for girls hosteller after 5:30 PM IST)
  const isCODEnabled = () => {
    if (!user || user.user_type !== 3) return false; // user_type 3 = Girls Hosteller
    
    // Use IST timezone for proper COD timing check
    return isAfter530PMIST();
  };

  useEffect(() => {
    checkAvailableUPIApps();
    
    // Set default payment method based on COD availability
    if (isCODEnabled()) {
      setSelectedPaymentMethod('cod');
    } else {
      setSelectedPaymentMethod('razorpay');
    }
  }, [user]);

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
      // Step 1: Create order in backend with COD flag
      const transactionId = generateTransactionId();
      
      const orderItemsForAPI = validatedOrderItems.map((item, index) => {
        console.log(`📝 COD - Processing cart item ${index}:`, {
          id: item.id,
          name: item.name,
          category: item.category,
          categoryType: typeof item.category,
          categoryId: item.category?.dish_category_id || item.category?.id,
          fullItem: item
        });
        
        return {
          dish_id: item.id || item.dish?.dish_id || item.dish_id, // item.id is the main field in RestaurantAppClean
          dish_category_id: item.category?.dish_category_id || item.category?.id || item.dish?.dish_category_id || item.dish?.category_id || item.dish_category_id,
          quantity: item.quantity,
          price: item.price || item.dish?.price,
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
        isParcel: false,
        deliveryRequired: false,
        transactionId,
        totalAmount,
        estimatedTime,
        paymentMethod: 'COD',
        COD: true, // Set COD flag
      };

      dispatch(createOrderStart());
      const orderResponse = await orderAPI.createOrder(userId, orderItemsForAPI, options);
      
      if (!orderResponse.success) {
        throw new Error(orderResponse.message || 'Failed to create order');
      }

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

      // Step 3: Update dish quantities in database
      try {
        await BillingDBHelper.updateDishQuantities(orderItemsForAPI);
        console.log('✅ Dish quantities updated successfully');
      } catch (quantityError) {
        console.warn('⚠️ Failed to update dish quantities:', quantityError);
        // Continue with order placement even if quantity update fails
      }

      // Order successful
      dispatch(setPaymentStatus(PAYMENT_STATUS.SUCCESS));
      dispatch(createOrderSuccess(orderResponse.data));
      dispatch(clearCart());
      
      showSuccess('COD Order placed successfully! Pay in cash when collecting your order.');
      
      setTimeout(() => {
        navigation.reset({
          index: 0,
          routes: [{ name: 'Main', params: { screen: 'Orders' } }],
        });
      }, 2000);

    } catch (error) {
      console.error('COD payment error:', error);
      dispatch(createOrderFailure(error.message));
      dispatch(setPaymentStatus(PAYMENT_STATUS.FAILED));
      
      showError(error.message || 'Something went wrong. Please try again.');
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
          fullItem: item
        });
        
        return {
          dish_id: item.id || item.dish?.dish_id || item.dish_id, // item.id is the main field in RestaurantAppClean
          dish_category_id: item.category?.dish_category_id || item.category?.id || item.dish?.dish_category_id || item.dish?.category_id || item.dish_category_id,
          quantity: item.quantity,
          price: item.price || item.dish?.price,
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
        isParcel: false,
        deliveryRequired: false,
        transactionId,
        totalAmount,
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

      // Step 2: Create Razorpay order
      const razorpayOrderData = {
        amount: totalAmount,
        receipt: `receipt_${transactionId}`,
        notes: {
          orderId: orderResponse.data.order_id,
          userId: userId,
        }
      };

      console.log('💰 Creating Razorpay order with data:', razorpayOrderData);
      const razorpayOrder = await RazorpayService.createRazorpayOrder(razorpayOrderData);
      
      console.log('🎯 Razorpay order result:', razorpayOrder);
      
      if (!razorpayOrder.success) {
        throw new Error('Failed to create Razorpay order');
      }

      // Step 3: Launch Razorpay payment
      const paymentData = {
        amount: totalAmount,
        orderId: razorpayOrder.orderId,
        customerName: user?.username || 'Customer',
        customerEmail: user?.email || '',
        customerPhone: user?.phone || '',
        description: `Food Order - ${orderItems.length} items`,
      };

      console.log('🚀 Launching Razorpay payment with data:', paymentData);
      const razorpayResult = await RazorpayService.initiatePayment(paymentData);

      console.log('✅ Razorpay payment result:', razorpayResult);

      if (razorpayResult.success) {
        // Step 4: Update payment status in database with transaction ID
        try {
          const userType = user?.user_type || 1; // Default to Day Scholar
          await BillingDBHelper.updatePaymentStatus(
            orderResponse.data.order_id, 
            'success', 
            razorpayResult.paymentId || razorpayResult.data?.razorpay_payment_id || transactionId,
            userType
          );
          console.log('✅ Payment status updated to success with transaction ID');
        } catch (statusError) {
          console.warn('⚠️ Failed to update payment status:', statusError);
          // Continue with success flow
        }

        // Step 5: Update dish quantities in database after successful payment
        try {
          await BillingDBHelper.updateDishQuantities(orderItemsForAPI);
          console.log('✅ Dish quantities updated successfully after payment');
        } catch (quantityError) {
          console.warn('⚠️ Failed to update dish quantities:', quantityError);
          // Continue with success flow even if quantity update fails
        }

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
      
      showError(error.message || 'Something went wrong. Please try again.');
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
        amount: totalAmount,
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
      showError(error.message);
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
        
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total Amount</Text>
          <Text style={styles.totalAmount}>
            {formatCurrency(totalAmount)}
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
        {isCODEnabled() && (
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
        return `Place COD Order - ${formatCurrency(totalAmount)}`;
      case 'razorpay':
        return `Pay ${formatCurrency(totalAmount)}`;
      default:
        return `Pay ${formatCurrency(totalAmount)}`;
    }
  };

  if (loading && !processingPayment) {
    return (
      <View style={styles.loadingContainer}>
        <PaymentLoader />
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
          <PaymentLoader />
          <Text style={styles.processingText}>
            {selectedPaymentMethod === 'cod' 
              ? 'Placing your COD order...' 
              : 'Processing payment...'}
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
