// Debug utility to help track payment and order data issues
// Run this in your mobile app to debug database responses

import { BillingDBHelper } from '../config/supabaseClient';

export const debugPaymentUpdate = async (orderId, paymentStatus, transactionId, userType) => {
  console.log('=== PAYMENT UPDATE DEBUG ===');
  
  try {
    // Step 1: Check current order status before update
    console.log('1. Checking current order status...');
    const { data: currentOrder, error: fetchError } = await supabase
      .from('order_table')
      .select('*')
      .eq('order_id', orderId)
      .single();
    
    if (fetchError) {
      console.error('❌ Error fetching current order:', fetchError);
    } else {
      console.log('📊 Current order data:', {
        order_id: currentOrder.order_id,
        payment_status: currentOrder.payment_status,
        rz_transaction_id: currentOrder.rz_transaction_id,
        created_at: currentOrder.created_at,
        user_id: currentOrder.user_id
      });
    }
    
    // Step 2: Attempt payment status update
    console.log('\n2. Attempting payment status update...');
    const updateResult = await BillingDBHelper.updatePaymentStatus(
      orderId, 
      paymentStatus, 
      transactionId, 
      userType
    );
    
    console.log('Update result:', updateResult);
    
    // Step 3: Verify the update worked
    console.log('\n3. Verifying update...');
    const { data: updatedOrder, error: verifyError } = await supabase
      .from('order_table')
      .select('*')
      .eq('order_id', orderId)
      .single();
    
    if (verifyError) {
      console.error('❌ Error verifying update:', verifyError);
    } else {
      console.log('✅ Updated order data:', {
        order_id: updatedOrder.order_id,
        payment_status: updatedOrder.payment_status,
        rz_transaction_id: updatedOrder.rz_transaction_id,
        created_at: updatedOrder.created_at,
        user_id: updatedOrder.user_id
      });
      
      console.log('🔍 Changes detected:', {
        payment_status_changed: currentOrder?.payment_status !== updatedOrder.payment_status,
        transaction_id_changed: currentOrder?.rz_transaction_id !== updatedOrder.rz_transaction_id,
        previous_payment_status: currentOrder?.payment_status,
        new_payment_status: updatedOrder.payment_status,
        previous_transaction_id: currentOrder?.rz_transaction_id,
        new_transaction_id: updatedOrder.rz_transaction_id
      });
    }
    
  } catch (error) {
    console.error('💥 Debug payment update failed:', error);
  }
};

export const debugOrderDates = async (userId) => {
  console.log('=== ORDER DATES DEBUG ===');
  
  try {
    const { data: orders, error } = await supabase
      .from('order_table')
      .select('order_id, created_at, payment_status, rz_transaction_id')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(5);
    
    if (error) {
      console.error('❌ Error fetching orders:', error);
      return;
    }
    
    console.log('📊 Recent orders (raw data):');
    orders.forEach((order, index) => {
      console.log(`Order ${index + 1}:`, {
        order_id: order.order_id,
        created_at_raw: order.created_at,
        created_at_type: typeof order.created_at,
        is_valid_date: !isNaN(new Date(order.created_at).getTime()),
        formatted_date: new Date(order.created_at).toISOString(),
        ist_formatted: new Date(order.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        payment_status: order.payment_status,
        transaction_id: order.rz_transaction_id
      });
    });
    
  } catch (error) {
    console.error('💥 Debug order dates failed:', error);
  }
};

// Test specific transaction ID scenario
export const testTransactionIdUpdate = async () => {
  console.log('=== TRANSACTION ID TEST ===');
  
  // Create a test order
  const testOrderData = {
    user_id: 1, // Replace with actual user ID
    order_status: 'PENDING',
    delivery_required: false,
    is_parcel: false,
    COD: false,
    payment_status: 'pending'
  };
  
  try {
    // Create test order
    const { data: newOrder, error: createError } = await supabase
      .from('order_table')
      .insert([testOrderData])
      .select()
      .single();
    
    if (createError) {
      console.error('❌ Error creating test order:', createError);
      return;
    }
    
    console.log('✅ Test order created:', newOrder);
    
    // Test payment update
    const testTransactionId = 'TEST_' + Date.now();
    await debugPaymentUpdate(newOrder.order_id, 'success', testTransactionId, 1);
    
  } catch (error) {
    console.error('💥 Transaction ID test failed:', error);
  }
};

export default {
  debugPaymentUpdate,
  debugOrderDates,
  testTransactionIdUpdate
};
