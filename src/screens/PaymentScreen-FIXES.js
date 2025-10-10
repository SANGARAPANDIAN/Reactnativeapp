// Fixed Payment Functions - COD and UPI Payment Issue Resolution

// COD Payment Fix - Add this to replace the existing handleCODPayment function
const handleCODPaymentFixed = async () => {
  setLoading(true);
  setProcessingPayment(true);
  
  try {
    console.log('💰 Starting COD payment process (using regular API for COD orders)');

    // Step 0: Verify user ID
    const userId = user?.user_id || user?.id;
    console.log('👤 COD Payment - User ID:', userId);
    console.log('👤 COD Payment - Full User:', user);
    
    if (!userId) {
      throw new Error('User not found. Please login again.');
    }

    // Step 1: Prepare order items for regular API (COD doesn't need secure API)
    const orderItemsForAPI = validatedOrderItems.map((item) => {
      console.log(`📝 COD - Processing cart item:`, {
        id: item.id,
        name: item.name,
        quantity: item.quantity,
        price: item.price
      });
      
      return {
        dish_id: item.id || item.dish?.dish_id || item.dish_id,
        quantity: item.quantity,
        price: item.price,
        name: item.name,
        total: item.price * item.quantity
      };
    });

    // Step 2: Prepare order options (COD-specific)
    const options = {
      estimatedTime: estimatedTime || 15,
      isParcel: isParcelModeActive, // Use automatic parcel setting
      deliveryRequired: false,
      paymentMethod: 'COD',
      userType: user?.user_type || 1
    };

    console.log('📝 COD Order Details:', {
      userId,
      itemsCount: orderItemsForAPI.length,
      options,
      finalTotal
    });

    // Step 3: Create order using regular API (not secure API for COD)
    dispatch(createOrderStart());
    console.log('📞 Creating COD order using regular API');
    
    const orderResponse = await orderAPI.createOrder(userId, orderItemsForAPI, options);
    
    console.log('📦 COD Order Response:', {
      success: orderResponse?.success,
      orderId: orderResponse?.data?.order_id,
      totalAmount: orderResponse?.data?.total_amount,
      error: orderResponse?.error
    });
    
    if (!orderResponse.success || !orderResponse.data?.order_id) {
      throw new Error(orderResponse.error || 'Failed to create COD order');
    }

    console.log('✅ COD Order created successfully with ID:', orderResponse.data.order_id);

    // Step 4: Update payment status (for compatibility with existing system)
    try {
      const userType = user?.user_type || 1;
      await BillingDBHelper.updatePaymentStatus(orderResponse.data.order_id, 'cod', null, userType);
      console.log('✅ Payment status updated to COD with user type:', userType);
    } catch (statusError) {
      console.warn('⚠️ Failed to update payment status (non-critical):', statusError);
    }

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
    }, 1000);

  } catch (error) {
    console.error('❌ COD payment error:', error);
    dispatch(createOrderFailure(error.message));
    dispatch(setPaymentStatus(PAYMENT_STATUS.FAILED));
    
    // Handle specific error types for COD
    let userMessage = 'COD order failed. Please try again.';
    
    if (error.message?.includes('stock')) {
      userMessage = 'Some items are out of stock. Please refresh and try again.';
      setTimeout(() => {
        navigation.navigate('Menu');
      }, 3000);
    } else if (error.message?.includes('User not found') || error.message?.includes('user')) {
      userMessage = 'User verification failed. Please login again.';
    } else if (error.message?.includes('network') || error.message?.includes('timeout')) {
      userMessage = 'Network error. Please check your connection and try again.';
    } else {
      userMessage = error.message || 'COD order failed. Please try again.';
    }
    
    showError(userMessage);
  } finally {
    setLoading(false);
    setProcessingPayment(false);
  }
};

// UPI Payment Fix - Enhanced error handling and configuration
const handleRazorpayPaymentFixed = async () => {
  console.log('🚀 Starting Enhanced Razorpay payment process...');
  setLoading(true);
  setProcessingPayment(true);
  
  let orderResponse = null;
  
  try {
    // Step 0: Validate configuration first
    const configValidation = RazorpayService.validateConfiguration();
    console.log('🔍 Razorpay Configuration validation:', configValidation);
    
    if (!configValidation.isValid) {
      throw new Error('Razorpay configuration is invalid. Please check your setup.');
    }
    
    console.log(`🔑 Using ${configValidation.mode} mode for payment`);

    // Step 0.1: Verify user
    const userId = user?.user_id || user?.id;
    console.log('👤 Razorpay Payment - User ID:', userId);
    
    if (!userId) {
      throw new Error('User not authenticated. Please login again.');
    }

    // Step 1: Pre-checkout stock validation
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

    // Step 2: Create order in backend first
    const transactionId = generateTransactionId();
    console.log('💳 Generated transaction ID:', transactionId);
    
    const orderItemsForAPI = validatedOrderItems.map((item, index) => {
      console.log(`📝 Razorpay - Processing cart item ${index}:`, {
        id: item.id,
        name: item.name,
        category: item.category,
        orderType: item.orderType || 'dine-in',
        price: item.price
      });
      
      return {
        dish_id: item.id || item.dish?.dish_id || item.dish_id,
        dish_category_id: item.category?.dish_category_id || item.category?.id || item.dish?.dish_category_id || item.dish?.category_id || item.dish_category_id,
        quantity: item.quantity,
        price: item.price || item.dish?.price,
        orderType: item.orderType || 'dine-in',
      };
    });

    const options = {
      isParcel: isParcelModeActive,
      deliveryRequired: false,
      transactionId,
      totalAmount: finalTotal,
      estimatedTime,
      paymentMethod: 'Razorpay',
      COD: false,
    };

    console.log('📞 Creating order before payment...');
    dispatch(createOrderStart());
    orderResponse = await orderAPI.createOrder(userId, orderItemsForAPI, options);
    
    console.log('📦 Order creation response:', orderResponse);
    
    if (!orderResponse.success) {
      throw new Error(orderResponse.message || 'Failed to create order');
    }

    // Step 3: Launch Razorpay payment
    const paymentData = {
      amount: finalTotal,
      orderId: orderResponse.data.order_id,
      customerName: user?.name || user?.username || 'Customer',
      description: `Food Order #${orderResponse.data.order_id} - ${validatedOrderItems.length} items`,
    };

    console.log('🚀 Launching Razorpay payment with data:', paymentData);
    
    // Show payment initiation message
    showSuccess(`Initiating ${configValidation.mode} payment... Opening payment gateway`);
    
    const razorpayResult = await RazorpayService.initiatePayment(paymentData);

    console.log('💳 Razorpay payment result:', JSON.stringify(razorpayResult, null, 2));
    
    if (razorpayResult.success) {
      // Step 4: Update payment status on success
      try {
        const userType = user?.user_type || 1;
        const transactionIdToSave = razorpayResult.paymentId || razorpayResult.data?.razorpay_payment_id || transactionId;
        
        console.log('🔄 Updating payment status with:', {
          orderId: orderResponse.data.order_id,
          transactionId: transactionIdToSave,
          userType
        });
        
        const updateResult = await BillingDBHelper.updatePaymentStatus(
          orderResponse.data.order_id, 
          'success', 
          transactionIdToSave,
          userType
        );
        
        console.log('✅ Payment status updated:', updateResult);
        
      } catch (statusError) {
        console.error('❌ Failed to update payment status:', statusError);
      }

      // Success flow
      dispatch(setPaymentStatus(PAYMENT_STATUS.SUCCESS));
      dispatch(createOrderSuccess(orderResponse.data));
      dispatch(clearCart());
      
      const orderNumber = orderResponse.data.order_id || 'N/A';
      const paymentId = razorpayResult.paymentId || 'N/A';
      showSuccess(`🎉 Payment Successful! Order #${orderNumber} (Payment ID: ${paymentId})`);
      
      setTimeout(() => {
        navigation.reset({
          index: 0,
          routes: [{ name: 'Main', params: { screen: 'Orders' } }],
        });
      }, 2000);

    } else {
      // Payment failed
      const errorCode = razorpayResult.code || 'UNKNOWN';
      const errorMessage = razorpayResult.error || 'Payment failed';
      
      console.error('❌ Razorpay payment failed:', { errorCode, errorMessage });
      
      // Handle different error types
      let userMessage = 'Payment failed. Please try again.';
      
      if (errorCode === 'PAYMENT_CANCELLED') {
        userMessage = 'Payment was cancelled. Please try again when ready.';
      } else if (errorCode === 'NETWORK_ERROR') {
        userMessage = 'Network error. Please check your connection and try again.';
      } else if (errorCode === 'CONFIG_ERROR') {
        userMessage = 'Payment service configuration error. Please contact support.';
      } else if (errorCode === 'RAZORPAY_SERVICE_ERROR') {
        userMessage = 'Razorpay service error. Please try again or use a different payment method.';
      } else {
        userMessage = `Payment failed: ${errorMessage}`;
      }
      
      throw new Error(userMessage);
    }

  } catch (error) {
    console.error('❌ Razorpay payment error:', error);
    
    // Clean up failed order if it was created
    if (orderResponse?.data?.order_id) {
      try {
        console.log('🔄 Cleaning up failed order:', orderResponse.data.order_id);
        await BillingDBHelper.updatePaymentStatus(orderResponse.data.order_id, 'failed', null, user?.user_type || 1);
      } catch (cleanupError) {
        console.error('❌ Failed to cleanup order:', cleanupError);
      }
    }
    
    dispatch(createOrderFailure(error.message));
    dispatch(setPaymentStatus(PAYMENT_STATUS.FAILED));
    
    showError(error.message || 'Payment failed. Please try again.');
    
  } finally {
    setLoading(false);
    setProcessingPayment(false);
  }
};

// Instructions to integrate these fixes:
// 1. Replace the existing handleCODPayment function with handleCODPaymentFixed
// 2. Replace the existing handleRazorpayPayment function with handleRazorpayPaymentFixed
// 3. Update the handlePayment function to call the fixed versions

export { handleCODPaymentFixed, handleRazorpayPaymentFixed };