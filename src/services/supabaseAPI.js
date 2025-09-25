// Updated Supabase-based API service for mobile app - Billing Software Integration
import supabase, { BillingDBHelper } from '../config/supabaseClient';
import { generateTransactionId } from '../utils/helpers';
import { getDatabaseTimestamp } from '../utils/timezoneUtils';

export const authAPI = {
  // User signup/registration - Now enabled with proper validation
  signup: async ({ username, password, role = 'customer' }) => {
    try {
      console.log('🔐 Signup attempt for username:', username);
      
      // Validate input
      if (!username || !password) {
        throw new Error('Username and password are required');
      }
      
      if (username.length < 3) {
        throw new Error('Username must be at least 3 characters long');
      }
      
      if (password.length < 6) {
        throw new Error('Password must be at least 6 characters long');
      }
      
      const result = await BillingDBHelper.createUser(username, password, role);
      
      if (result.error) {
        throw new Error(result.error);
      }

      console.log('✅ Signup successful for:', username);
      return {
        user: result.data.user,
        token: result.data.accessToken,
        success: true,
        message: 'Account created successfully',
      };
    } catch (error) {
      console.error('❌ Signup error:', error);
      throw new Error(error.message || 'Signup failed');
    }
  },

  // User login with username and password
  login: async ({ username, password }) => {
    try {
      const result = await BillingDBHelper.signInUser(username, password);
      
      if (result.error) {
        throw new Error(result.error);
      }

      return {
        user: result.data.user,
        token: result.data.accessToken,
        success: true,
        message: 'Login successful',
      };
    } catch (error) {
      console.error('Login error:', error);
      throw new Error(error.message || 'Login failed');
    }
  },

  // User logout
  logout: async () => {
    try {
      const result = await BillingDBHelper.signOutUser();
      
      if (result.error) {
        throw new Error(result.error);
      }

      return {
        success: true,
        message: 'Logout successful',
      };
    } catch (error) {
      console.error('Logout error:', error);
      return {
        success: false,
        error: error.message,
        message: 'Logout failed',
      };
    }
  },

  // Get current user session
  getCurrentSession: async () => {
    try {
      const result = await BillingDBHelper.getCurrentUser();
      
      return {
        success: !result.error,
        data: result.data,
        error: result.error,
      };
    } catch (error) {
      console.error('Get current session error:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  },

  // Update user type (1 - Day Scholar, 2 - Boys Hosteller, 3 - Girls Hosteller)
  updateUserType: async (userId, userType) => {
    try {
      console.log('🔄 Updating user type - Input validation:', { userId, userType, userIdType: typeof userId });
      
      // Validate inputs
      if (!userId) {
        throw new Error('User ID is required');
      }
      
      // Convert userId to number if it's a string
      const numericUserId = parseInt(userId, 10);
      if (isNaN(numericUserId)) {
        throw new Error(`Invalid user ID format: ${userId}`);
      }
      
      if (!userType || ![1, 2, 3].includes(userType)) {
        throw new Error('User type must be 1 (Day Scholar), 2 (Boys Hosteller), or 3 (Girls Hosteller)');
      }

      console.log('🔍 Converted user ID:', { original: userId, converted: numericUserId });

      // First, check if user exists with detailed logging
      console.log('🔍 Checking user existence...');
      const { data: existingUser, error: checkError } = await supabase
        .from('user_table')
        .select('user_id, username, user_type')
        .eq('user_id', numericUserId)
        .single();

      console.log('📊 User existence check result:', { existingUser, checkError });

      if (checkError) {
        console.error('❌ Error checking user existence:', checkError);
        throw new Error(`User verification failed: ${checkError.message}`);
      }

      if (!existingUser) {
        // Additional debug - search for user with different approaches
        console.log('🔍 User not found, trying alternative searches...');
        
        const { data: allUsers, error: allUsersError } = await supabase
          .from('user_table')
          .select('user_id, username, user_type')
          .limit(5);
          
        console.log('👥 Sample users in database:', allUsers);
        
        throw new Error(`No user found with ID: ${numericUserId}. Check user_id in database.`);
      }

      console.log('✅ User found:', existingUser);

      // Update user type - using service role for admin operations
      console.log('🔄 Executing user type update...');
      
      const updateData = { 
        user_type: userType,
        updated_at: getDatabaseTimestamp()
      };

      console.log('🔄 Executing update with data:', updateData);
      console.log('🎯 Update target: user_id =', numericUserId);

      // Use raw SQL for better control and to bypass potential RLS issues
      const { data, error } = await supabase.rpc('update_user_type', {
        user_id_param: numericUserId,
        user_type_param: userType
      });

      // If RPC doesn't exist, fall back to direct update
      if (error && error.message.includes('function update_user_type')) {
        console.log('📝 RPC not available, using direct update...');
        
        const { data: directData, error: directError } = await supabase
          .from('user_table')
          .update(updateData)
          .eq('user_id', numericUserId)
          .select('user_id, username, user_type');

        if (directError) {
          console.error('❌ Direct update error:', directError);
          throw new Error(`Database update failed: ${directError.message}`);
        }

        // Verify the update worked
        const { data: verifyUser, error: verifyError } = await supabase
          .from('user_table')
          .select('user_id, username, user_type')
          .eq('user_id', numericUserId)
          .single();

        if (verifyError) {
          console.error('❌ Verification failed:', verifyError);
          throw new Error(`Update verification failed: ${verifyError.message}`);
        }

        if (verifyUser.user_type !== userType) {
          console.error('❌ Update did not take effect:', {
            expected: userType,
            actual: verifyUser.user_type
          });
          throw new Error(`Update failed: user_type is still ${verifyUser.user_type}, expected ${userType}`);
        }

        const userTypeLabels = {
          1: 'Day Scholar',
          2: 'Boys Hosteller', 
          3: 'Girls Hosteller'
        };

        console.log(`✅ User type updated successfully: ${existingUser.username} → ${userTypeLabels[userType]}`);

        return {
          success: true,
          data: verifyUser,
          message: `User type updated to ${userTypeLabels[userType]}`,
        };
      } else if (error) {
        console.error('❌ RPC update error:', error);
        throw new Error(`Database update failed: ${error.message}`);
      }

      console.log('✅ User type updated via RPC');
      
      // Verify the update
      const { data: verifyUser, error: verifyError } = await supabase
        .from('user_table')
        .select('user_id, username, user_type')
        .eq('user_id', numericUserId)
        .single();

      if (verifyUser.user_type !== userType) {
        throw new Error(`Update failed: user_type is still ${verifyUser.user_type}, expected ${userType}`);
      }

      const userTypeLabels = {
        1: 'Day Scholar',
        2: 'Boys Hosteller', 
        3: 'Girls Hosteller'
      };

      return {
        success: true,
        data: verifyUser,
        message: `User type updated to ${userTypeLabels[userType]}`,
      };
    } catch (error) {
      console.error('💥 Update user type error:', error);
      return {
        success: false,
        error: error.message,
        message: 'Failed to update user type',
      };
    }
  },

  // Get user profile including user_type
  getUserProfile: async (userId) => {
    try {
      const { data, error } = await supabase
        .from('user_table')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (error) {
        throw new Error(error.message);
      }

      return {
        success: true,
        data: data,
      };
    } catch (error) {
      console.error('Get user profile error:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  },

  // Legacy OTP methods for backward compatibility (simplified)
  sendOTP: async (username) => {
    // For demo purposes, always return success
    return {
      success: true,
      message: 'OTP sent successfully',
    };
  },

  verifyOTP: async (username, otp) => {
    // For demo purposes, accept any 4-digit OTP
    if (otp.length >= 4) {
      // Create a demo user if doesn't exist
      const demoPassword = 'demo123';
      await BillingDBHelper.createUser(username, demoPassword, 'customer');
      
      // Login with demo credentials
      const result = await BillingDBHelper.signInUser(username, demoPassword);
      
      if (result.error) {
        throw new Error(result.error);
      }

      return {
        user: result.data.user,
        token: result.data.accessToken,
        success: true,
        message: 'OTP verified successfully',
      };
    }
    
    throw new Error('Invalid OTP');
  },
};

export const menuAPI = {
  // Get all menu items (alias for getDishes for compatibility)
  getMenu: async () => {
    try {
      const result = await BillingDBHelper.getDishes();
      
      if (result.error) {
        throw new Error(result.error);
      }

      return {
        success: true,
        data: result.data,
      };
    } catch (error) {
      console.error('Get menu error:', error);
      throw new Error(error.message || 'Failed to fetch menu');
    }
  },

  // Get all dishes with categories
  getDishes: async () => {
    try {
      const result = await BillingDBHelper.getDishes();
      
      if (result.error) {
        throw new Error(result.error);
      }

      return {
        success: true,
        data: result.data,
      };
    } catch (error) {
      console.error('Get dishes error:', error);
      throw new Error(error.message || 'Failed to fetch dishes');
    }
  },

  // Subscribe to inventory updates (simplified implementation for now)
  subscribeToInventoryUpdates: (callback) => {
    try {
      // For now, return a dummy subscription object
      // In a real implementation, this would use Supabase real-time subscriptions
      console.log('Setting up inventory updates subscription...');
      
      // Simulate real-time updates with periodic checks (optional)
      const interval = setInterval(async () => {
        try {
          // You can implement actual change detection here if needed
          // For now, we'll just log that we're checking for updates
          console.log('Checking for inventory updates...');
        } catch (error) {
          console.error('Error checking inventory updates:', error);
        }
      }, 30000); // Check every 30 seconds

      // Return subscription object with unsubscribe method
      return {
        unsubscribe: () => {
          console.log('Unsubscribing from inventory updates...');
          clearInterval(interval);
        }
      };
    } catch (error) {
      console.error('Failed to setup inventory updates:', error);
      return {
        unsubscribe: () => {}
      };
    }
  },

  // Get dish categories
  getCategories: async () => {
    try {
      const result = await BillingDBHelper.getDishCategories();
      
      if (result.error) {
        throw new Error(result.error);
      }

      return {
        success: true,
        data: result.data,
      };
    } catch (error) {
      console.error('Get categories error:', error);
      throw new Error(error.message || 'Failed to fetch categories');
    }
  },

  // Get dishes by category
  getDishesByCategory: async (categoryId) => {
    try {
      const { data, error } = await supabase
        .from('dishes')
        .select(`
          *,
          category:dishes_category(*)
        `)
        .eq('dish_category_id', categoryId)
        .order('name');

      if (error) throw error;

      return {
        success: true,
        data,
      };
    } catch (error) {
      console.error('Get dishes by category error:', error);
      throw new Error(error.message || 'Failed to fetch dishes by category');
    }
  },

  // Search dishes
  searchDishes: async (query) => {
    try {
      const { data, error } = await supabase
        .from('dishes')
        .select(`
          *,
          category:dishes_category(*)
        `)
        .ilike('name', `%${query}%`)
        .order('name');

      if (error) throw error;

      return {
        success: true,
        data,
      };
    } catch (error) {
      console.error('Search dishes error:', error);
      throw new Error(error.message || 'Failed to search dishes');
    }
  },
};

export const orderAPI = {
  // Create new order with atomic stock reservation (prevents race conditions)
  createOrder: async (userId, orderItems, options = {}) => {
    try {
      console.log('🏗️ supabaseAPI.createOrder called with atomic stock reservation:', {
        userId,
        itemsCount: orderItems.length,
        options
      });
      
      const { isParcel = false, deliveryRequired = false } = options;
      
      // Use atomic order creation with stock reservation
      const result = await BillingDBHelper.createOrderWithStockReservation(
        userId, 
        orderItems, 
        isParcel, 
        deliveryRequired,
        options  // Pass the full options object
      );
      
      console.log('📦 BillingDBHelper.createOrderWithStockReservation result:', result);
      
      // Check for actual error (result.error is not null) or explicit failure (result.success === false)
      if (result.error || result.success === false) {
        console.error('❌ Atomic order creation failed:', result.error);
        const error = new Error(result.error || 'Failed to create order');
        error.requiresRefresh = result.requiresRefresh;
        throw error;
      }

      // Check if we have valid data (successful order creation returns data)
      if (!result.data) {
        console.error('❌ No order data returned from creation');
        throw new Error('Order creation failed: No data returned');
      }

      console.log('✅ Order created successfully with atomic stock reservation:', result.data);
      return {
        success: true,
        data: result.data,
        message: 'Order created successfully',
      };
    } catch (error) {
      console.error('Create order error:', error);
      const thrownError = new Error(error.message || 'Failed to create order');
      thrownError.requiresRefresh = error.requiresRefresh;
      throw thrownError;
    }
  },

  // Get user orders
  getUserOrders: async (userId) => {
    try {
      const result = await BillingDBHelper.getUserOrders(userId);
      
      if (result.error) {
        throw new Error(result.error);
      }

      return {
        success: true,
        data: result.data,
      };
    } catch (error) {
      console.error('Get user orders error:', error);
      throw new Error(error.message || 'Failed to fetch orders');
    }
  },

  // Get orders (alias for getUserOrders for compatibility)
  getOrders: async (token, userId = null) => {
    try {
      console.log('🔍 getOrders called with userId:', userId);
      
      let query = supabase
        .from('order_table')
        .select(`
          *,
          order_items(
            *,
            dish:dishes(
              *,
              category:dishes_category(*)
            ),
            category:dishes_category(*)
          ),
          bills:bill_table(*)
        `)
        .order('created_at', { ascending: false });

      // If userId is provided, filter by it or include null user_id orders for admin
      if (userId) {
        console.log('🔒 Filtering orders by user_id:', userId);
        
        // For admin user (user_id: 1), also show orders with null user_id (existing orders)
        if (userId === 1) {
          console.log('👑 Admin user - including orders with null user_id');
          query = query.or(`user_id.eq.${userId},user_id.is.null`);
        } else {
          // For regular users, only show their orders
          query = query.eq('user_id', userId);
        }
      } else {
        console.log('⚠️ No userId provided, fetching all orders');
      }
      
      const { data, error } = await query;

      if (error) {
        console.error('❌ Supabase query error:', error);
        throw error;
      }

      console.log('📦 Found orders:', data.length);
      if (data.length > 0) {
        console.log('👤 Sample order user_ids:', data.map(order => order.user_id).slice(0, 3));
        // Debug order items with dish data
        const sampleOrder = data[0];
        if (sampleOrder.order_items && sampleOrder.order_items.length > 0) {
          console.log('🍽️ Sample order items structure:', JSON.stringify(sampleOrder.order_items[0], null, 2));
          console.log('🏷️ Category data check:', {
            orderItemCategory: sampleOrder.order_items[0].category,
            dishCategoryRelation: sampleOrder.order_items[0].dish?.category,
            hasDishCategoryId: !!sampleOrder.order_items[0].dish_category_id,
            dishCategoryIdValue: sampleOrder.order_items[0].dish_category_id
          });
        }
      }

      return {
        success: true,
        orders: data,
      };
    } catch (error) {
      console.error('Get orders error:', error);
      return {
        success: false,
        message: error.message || 'Failed to fetch orders',
        orders: [],
      };
    }
  },

  // Get single order by ID
  getOrderById: async (orderId, token = null) => {
    try {
      console.log('🔍 getOrderById called with orderId:', orderId);
      
      const { data, error } = await supabase
        .from('order_table')
        .select(`
          *,
          order_items(
            *,
            dish:dishes(*)
          ),
          bills:bill_table(*)
        `)
        .eq('order_id', orderId)
        .single();

      if (error) {
        console.error('❌ Supabase query error:', error);
        throw error;
      }

      console.log('📦 Found order:', data);
      if (data.order_items && data.order_items.length > 0) {
        console.log('🍽️ Order items structure:', JSON.stringify(data.order_items[0], null, 2));
      }

      return {
        success: true,
        order: data,
      };
    } catch (error) {
      console.error('Get order by ID error:', error);
      return {
        success: false,
        message: error.message || 'Failed to fetch order details',
        order: null,
      };
    }
  },

  // Update order status
  updateOrderStatus: async (orderId, status) => {
    try {
      const { data, error } = await supabase
        .from('order_table')
        .update({ order_status: status })
        .eq('order_id', orderId)
        .select()
        .single();

      if (error) throw error;

      return {
        success: true,
        data,
        message: 'Order status updated',
      };
    } catch (error) {
      console.error('Update order status error:', error);
      throw new Error(error.message || 'Failed to update order status');
    }
  },

  // Cancel order
  cancelOrder: async (orderId) => {
    try {
      return await orderAPI.updateOrderStatus(orderId, 'CANCELLED');
    } catch (error) {
      console.error('Cancel order error:', error);
      throw new Error(error.message || 'Failed to cancel order');
    }
  },

  // Get failed orders (for admin visibility)
  getFailedOrders: async (limit = 50) => {
    try {
      const result = await BillingDBHelper.getFailedOrders(limit);
      
      if (result.error) {
        throw new Error(result.error);
      }

      return {
        success: true,
        data: result.data,
        message: 'Failed orders retrieved successfully',
      };
    } catch (error) {
      console.error('Get failed orders error:', error);
      throw new Error(error.message || 'Failed to get failed orders');
    }
  },

  // Get user's failed orders
  getUserFailedOrders: async (userId) => {
    try {
      const result = await BillingDBHelper.getUserFailedOrders(userId);
      
      if (result.error) {
        throw new Error(result.error);
      }

      return {
        success: true,
        data: result.data,
        message: 'User failed orders retrieved successfully',
      };
    } catch (error) {
      console.error('Get user failed orders error:', error);
      throw new Error(error.message || 'Failed to get user failed orders');
    }
  },

  // Release stock for failed order (utility method)
  releaseStockForFailedOrder: async (orderId) => {
    try {
      const result = await BillingDBHelper.releaseStockForFailedOrder(orderId);
      
      return {
        success: result.success,
        data: result.data,
        message: result.message || (result.success ? 'Stock released successfully' : 'Failed to release stock'),
        error: result.error,
      };
    } catch (error) {
      console.error('Release stock for failed order error:', error);
      throw new Error(error.message || 'Failed to release stock for failed order');
    }
  },
};

export const paymentAPI = {
  // Process payment
  processPayment: async (orderId, userId, amount, paymentMethod = 'COD') => {
    try {
      const transactionId = generateTransactionId();
      
      const { data, error } = await supabase
        .from('bill_table')
        .insert({
          order_id: orderId,
          user_id: userId,
          mode_of_payment: paymentMethod,
          bill_amount: amount,
          transaction_id: transactionId,
          transaction_status: paymentMethod === 'COD' ? true : false,
          Biller: 'Mobile App',
          date_time: getDatabaseTimestamp()
        })
        .select()
        .single();

      if (error) throw error;

      // Update order status to PAID if payment successful
      if (data.transaction_status) {
        await orderAPI.updateOrderStatus(orderId, 'CONFIRMED');
      }

      return {
        success: true,
        data,
        transactionId,
        message: 'Payment processed successfully',
      };
    } catch (error) {
      console.error('Process payment error:', error);
      throw new Error(error.message || 'Payment processing failed');
    }
  },

  // Get payment history
  getPaymentHistory: async (userId) => {
    try {
      const { data, error } = await supabase
        .from('bill_table')
        .select(`
          *,
          order:order_table(
            *,
            order_items(
              *,
              dish:dishes(*)
            )
          )
        `)
        .eq('user_id', userId)
        .order('date_time', { ascending: false });

      if (error) throw error;

      return {
        success: true,
        data,
      };
    } catch (error) {
      console.error('Get payment history error:', error);
      throw new Error(error.message || 'Failed to fetch payment history');
    }
  },
};

export const qrAPI = {
  // Generate QR code data (for table orders)
  generateQRData: async (tableNumber, restaurantId = 1) => {
    try {
      const qrData = {
        type: 'table_order',
        tableNumber,
        restaurantId,
        timestamp: getDatabaseTimestamp(),
      };

      return {
        success: true,
        data: JSON.stringify(qrData),
      };
    } catch (error) {
      console.error('Generate QR data error:', error);
      throw new Error(error.message || 'Failed to generate QR data');
    }
  },

  // Scan QR code and handle different types
  scanQR: async (qrData, token) => {
    try {
      const data = JSON.parse(qrData);
      
      if (data.type === 'table_order') {
        return {
          success: true,
          data: {
            type: 'table_order',
            tableNumber: data.tableNumber,
            restaurantId: data.restaurantId,
          },
        };
      }

      if (data.type === 'billing_kiosk' && data.action === 'print_today_bills') {
        // Handle billing kiosk QR scan
        return await qrAPI.processBillingKioskScan(token);
      }

      throw new Error('Invalid QR code type');
    } catch (error) {
      console.error('QR scan error:', error);
      throw new Error(error.message || 'Invalid QR code');
    }
  },

  // Process billing kiosk QR scan
  processBillingKioskScan: async (token) => {
    try {
      // Get current user from session (not from token)
      const result = await BillingDBHelper.getCurrentUser();
      if (result.error || !result.data) {
        throw new Error('User authentication failed - please login again');
      }

      const userData = result.data.user;
      console.log('✅ Current user found:', userData.username);
      console.log('🔍 User data structure:', { 
        user_id: userData.user_id, 
        username: userData.username, 
        role: userData.role 
      });

      // Get today's date range
      const today = new Date();
      const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const endOfDay = new Date(startOfDay);
      endOfDay.setDate(endOfDay.getDate() + 1);

      console.log('📅 Looking for orders between:', { 
        start: startOfDay.toISOString(), 
        end: endOfDay.toISOString(),
        user_id: userData.user_id 
      });

      // Fetch pending orders for today that have been paid (either success or cod)
      const { data: pendingOrders, error: ordersError } = await supabase
        .from('order_table')
        .select('*')
        .eq('user_id', userData.user_id)
        .in('payment_status', ['success', 'cod'])
        .eq('order_status', 'PENDING')
        .gte('created_at', startOfDay.toISOString())
        .lt('created_at', endOfDay.toISOString())
        .order('created_at', { ascending: false });

      if (ordersError) {
        console.error('❌ Orders fetch error:', ordersError);
        throw new Error('Failed to fetch pending orders: ' + ordersError.message);
      }

      console.log('📦 Pending orders found:', pendingOrders?.length || 0);

      if (!pendingOrders || pendingOrders.length === 0) {
        return {
          success: false,
          message: 'No pending orders found for today',
          ordersCount: 0,
        };
      }

      // Update orders from pending to completed
      const orderIds = pendingOrders.map(order => order.order_id);
      const { error: updateError } = await supabase
        .from('order_table')
        .update({ order_status: 'COMPLETED' })
        .in('order_id', orderIds);

      if (updateError) {
        console.error('❌ Update orders error:', updateError);
        throw new Error('Failed to update order status: ' + updateError.message);
      }

      console.log('✅ Updated orders to completed:', orderIds);

      // Prepare bill data for kiosk
      const billData = {
        username: userData.username,
        user_id: userData.user_id,
        orders: pendingOrders,
        scan_timestamp: getDatabaseTimestamp(),
      };

      // Send data to kiosk for printing
      await qrAPI.sendBillDataToKiosk(billData);

      return {
        success: true,
        message: `Successfully processed ${pendingOrders.length} order(s) for printing`,
        ordersCount: pendingOrders.length,
        orders: pendingOrders,
        user: userData,
      };

    } catch (error) {
      console.error('Billing kiosk scan error:', error);
      throw new Error(error.message || 'Failed to process billing kiosk scan');
    }
  },

  // Send bill data to kiosk for printing
  sendBillDataToKiosk: async (billData) => {
    try {
      // Insert a print job record
      const { error: insertError } = await supabase
        .from('print_jobs')
        .insert({
          user_id: billData.user_id,
          username: billData.username,
          orders_data: JSON.stringify(billData.orders),
          status: 'pending',
          created_at: getDatabaseTimestamp(),
        });

      if (insertError) {
        console.error('Failed to create print job:', insertError);
        throw new Error('Failed to create print job: ' + insertError.message);
      }

      return {
        success: true,
        message: 'Bill data sent to kiosk',
      };

    } catch (error) {
      console.error('Send bill data error:', error);
      throw new Error(error.message || 'Failed to send bill data to kiosk');
    }
  },

  // Process QR scan result (legacy method for backward compatibility)
  processQRScan: async (qrData) => {
    try {
      const data = JSON.parse(qrData);
      
      if (data.type === 'table_order') {
        return {
          success: true,
          data: {
            type: 'table_order',
            tableNumber: data.tableNumber,
            restaurantId: data.restaurantId,
          },
        };
      }

      throw new Error('Invalid QR code');
    } catch (error) {
      console.error('Process QR scan error:', error);
      throw new Error(error.message || 'Invalid QR code');
    }
  },
};

// Utility functions
export const utilsAPI = {
  // Test database connection
  testConnection: async () => {
    try {
      const { data, error } = await supabase
        .from('dishes_category')
        .select('count(*)')
        .limit(1);

      if (error) throw error;

      return {
        success: true,
        message: 'Database connection successful',
      };
    } catch (error) {
      console.error('Test connection error:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  },
};
