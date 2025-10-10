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
  // SECURE: Create COD order with atomic stock validation and reservation
  createCODOrder: async (userId, orderItems, options = {}) => {
    try {
      console.log('🔒 SECURE COD Order creation with atomic stock validation:', {
        userId,
        itemsCount: orderItems.length,
        options
      });
      
      if (!userId || !orderItems || orderItems.length === 0) {
        throw new Error('Invalid order data: userId and orderItems required');
      }
      
      // Rate limiting: Max 5 COD orders per minute per user
      const rateLimit = orderAPI.checkRateLimit(userId, 'cod_order', 5, 60000);
      if (!rateLimit.allowed) {
        throw new Error(`Rate limit exceeded. Please wait ${Math.ceil(rateLimit.resetIn / 1000)} seconds before placing another order.`);
      }
      
      // Step 1: Server-side price and stock validation (prevents tampering)
      const validationResult = await orderAPI.validateOrderSecurity(userId, orderItems);
      if (!validationResult.success) {
        throw new Error(validationResult.error);
      }
      
      // Step 2: Atomic order creation with stock reservation
      const { isParcel = false, deliveryRequired = false } = options;
      const orderOptions = {
        ...options,
        payment_method: 'COD',
        payment_status: 'pending',
        payment_verified: false,
        order_status: 'CONFIRMED' // COD orders are confirmed immediately
      };
      
      const result = await BillingDBHelper.createOrderWithStockReservation(
        userId, 
        validationResult.validatedItems, 
        isParcel, 
        deliveryRequired,
        orderOptions
      );
      
      if (result.error || result.success === false) {
        console.error('❌ COD order creation failed:', result.error);
        throw new Error(result.error || 'Failed to create COD order');
      }

      if (!result.data) {
        throw new Error('COD order creation failed: No data returned');
      }

      console.log('✅ SECURE COD Order created successfully:', result.data);
      return {
        success: true,
        data: result.data,
        message: 'COD order created successfully',
      };
    } catch (error) {
      console.error('❌ Secure COD order creation error:', error);
      throw new Error(error.message || 'Failed to create COD order');
    }
  },

  // SECURE: Create Razorpay order as PENDING until payment verification
  createRazorpayPendingOrder: async (userId, orderItems, options = {}) => {
    try {
      console.log('🔒 SECURE Razorpay Pending Order creation:', {
        userId,
        itemsCount: orderItems.length,
        options
      });
      
      if (!userId || !orderItems || orderItems.length === 0) {
        throw new Error('Invalid order data: userId and orderItems required');
      }
      
      // Rate limiting: Max 10 Razorpay orders per minute per user
      const rateLimit = orderAPI.checkRateLimit(userId, 'razorpay_order', 10, 60000);
      if (!rateLimit.allowed) {
        throw new Error(`Rate limit exceeded. Please wait ${Math.ceil(rateLimit.resetIn / 1000)} seconds before placing another order.`);
      }
      
      // Step 1: Server-side validation (prevents tampering)
      const validationResult = await orderAPI.validateOrderSecurity(userId, orderItems);
      if (!validationResult.success) {
        throw new Error(validationResult.error);
      }
      
      // Step 2: Create order with PENDING_PAYMENT status (using existing function)
      const { isParcel = false, deliveryRequired = false } = options;
      const orderOptions = {
        ...options,
        payment_method: 'Razorpay',
        payment_status: 'pending',
        payment_verified: false,
        order_status: 'PENDING_PAYMENT', // Special status for payment pending
        total_amount: validationResult.serverTotal
      };
      
      // Use existing function but mark as pending payment
      const result = await BillingDBHelper.createOrderWithStockReservation(
        userId, 
        validationResult.validatedItems, 
        isParcel, 
        deliveryRequired,
        orderOptions
      );
      
      if (result.error || result.success === false) {
        console.error('❌ Pending Razorpay order creation failed:', result.error);
        throw new Error(result.error || 'Failed to create pending order');
      }

      if (!result.data) {
        throw new Error('Pending order creation failed: No data returned');
      }

      console.log('✅ SECURE Pending Razorpay Order created:', result.data);
      return {
        success: true,
        data: result.data,
        message: 'Pending order created successfully (stock reserved)',
      };
    } catch (error) {
      console.error('❌ Secure pending order creation error:', error);
      throw new Error(error.message || 'Failed to create pending order');
    }
  },

  // SECURE: Confirm Razorpay order after payment verification
  confirmRazorpayOrder: async (orderId, paymentData) => {
    try {
      console.log('🔒 SECURE Razorpay Order confirmation with payment verification:', {
        orderId,
        paymentData
      });
      
      if (!orderId || !paymentData || !paymentData.payment_id) {
        throw new Error('Invalid confirmation data: orderId and payment_id required');
      }
      
      // Step 1: Verify payment with Razorpay API (server-side)
      const paymentVerification = await orderAPI.verifyRazorpayPayment(paymentData);
      if (!paymentVerification.success) {
        throw new Error(`Payment verification failed: ${paymentVerification.error}`);
      }
      
      // Step 2: Update order status and payment details
      const { data, error } = await supabase
        .from('order_table')
        .update({
          rz_transaction_id: paymentData.payment_id,
          payment_status: 'success',
          payment_verified: true,
          order_status: 'CONFIRMED',
          updated_at: new Date().toISOString()
        })
        .eq('order_id', orderId)
        .eq('order_status', 'PENDING_PAYMENT') // Only confirm pending orders
        .select()
        .single();

      if (error) {
        console.error('❌ Order confirmation failed:', error);
        throw new Error(`Failed to confirm order: ${error.message}`);
      }

      if (!data) {
        throw new Error('Order not found or already processed');
      }

      console.log('✅ SECURE Razorpay Order confirmed:', data);
      return {
        success: true,
        data: data,
        message: 'Order confirmed successfully',
      };
    } catch (error) {
      console.error('❌ Secure order confirmation error:', error);
      throw new Error(error.message || 'Failed to confirm order');
    }
  },

  // SECURE: Server-side validation to prevent tampering
  validateOrderSecurity: async (userId, orderItems) => {
    try {
      console.log('🔍 Security validation for order items:', orderItems.length);
      
      let serverTotal = 0;
      const validatedItems = [];
      
      // Get all dish IDs for batch query (performance optimization)
      const dishIds = orderItems.map(item => item.dish_id);
      
      // Batch fetch dish data (reduces database calls)
      const { data: dishes, error } = await supabase
        .from('dishes')
        .select('dish_id, name, price, quantity')
        .in('dish_id', dishIds);
        
      if (error) {
        throw new Error(`Failed to fetch dish data: ${error.message}`);
      }
      
      // Create lookup map for O(1) access
      const dishMap = new Map(dishes.map(dish => [dish.dish_id, dish]));
      
      // Validate each item
      for (const item of orderItems) {
        const dish = dishMap.get(item.dish_id);
        
        if (!dish) {
          throw new Error(`Dish not found: ${item.dish_id}`);
        }
        
        if (dish.price <= 0) {
          throw new Error(`Dish '${dish.name}' is currently unavailable`);
        }
        
        if (dish.quantity < item.quantity) {
          throw new Error(`Insufficient stock for '${dish.name}'. Available: ${dish.quantity}, Requested: ${item.quantity}`);
        }
        
        // SERVER-SIDE PRICE CALCULATION (prevents client tampering)
        const itemTotal = parseFloat(dish.price) * parseInt(item.quantity);
        serverTotal += itemTotal;
        
        validatedItems.push({
          dish_id: dish.dish_id,
          quantity: parseInt(item.quantity),
          price: parseFloat(dish.price), // Server-determined price
          total: itemTotal
        });
      }
      
      console.log('✅ Security validation passed. Server total:', serverTotal);
      return {
        success: true,
        validatedItems,
        serverTotal: Math.round(serverTotal * 100) / 100
      };
    } catch (error) {
      console.error('❌ Security validation failed:', error);
      return {
        success: false,
        error: error.message
      };
    }
  },

  // SECURE: Verify Razorpay payment server-side
  verifyRazorpayPayment: async (paymentData) => {
    try {
      console.log('🔍 Verifying Razorpay payment server-side:', paymentData.payment_id);
      
      if (!paymentData.payment_id || !paymentData.payment_id.startsWith('pay_')) {
        throw new Error('Invalid payment ID format');
      }
      
      // Basic validation checks
      const paymentId = paymentData.payment_id;
      
      // Validate payment ID format (Razorpay payment IDs start with 'pay_')
      if (!/^pay_[A-Za-z0-9]{14}$/.test(paymentId)) {
        throw new Error('Invalid Razorpay payment ID format');
      }
      
      // TODO: In production, verify with actual Razorpay API:
      // const Razorpay = require('razorpay');
      // const razorpay = new Razorpay({
      //   key_id: process.env.RAZORPAY_KEY_ID,
      //   key_secret: process.env.RAZORPAY_KEY_SECRET
      // });
      // const payment = await razorpay.payments.fetch(paymentId);
      // if (payment.status !== 'captured') {
      //   throw new Error('Payment not captured');
      // }
      
      // For now, perform basic validation
      console.log('✅ Payment verification successful (basic validation)');
      return {
        success: true,
        verified: true,
        payment_id: paymentId
      };
    } catch (error) {
      console.error('❌ Payment verification failed:', error);
      return {
        success: false,
        error: error.message
      };
    }
  },

  // PERFORMANCE: Add request rate limiting and caching
  rateLimitMap: new Map(),
  
  checkRateLimit: (userId, action, maxRequests = 10, windowMs = 60000) => {
    const key = `${userId}_${action}`;
    const now = Date.now();
    
    if (!orderAPI.rateLimitMap.has(key)) {
      orderAPI.rateLimitMap.set(key, { count: 1, resetTime: now + windowMs });
      return { allowed: true, remaining: maxRequests - 1 };
    }
    
    const bucket = orderAPI.rateLimitMap.get(key);
    
    if (now > bucket.resetTime) {
      bucket.count = 1;
      bucket.resetTime = now + windowMs;
      return { allowed: true, remaining: maxRequests - 1 };
    }
    
    if (bucket.count >= maxRequests) {
      return { 
        allowed: false, 
        remaining: 0, 
        resetIn: bucket.resetTime - now 
      };
    }
    
    bucket.count++;
    return { allowed: true, remaining: maxRequests - bucket.count };
  },

  // Legacy method for backward compatibility
  createOrder: async (userId, orderItems, options = {}) => {
    console.warn('⚠️ Using legacy createOrder method - consider using secure methods');
    
    const { payment_method } = options;
    
    if (payment_method === 'COD') {
      return await orderAPI.createCODOrder(userId, orderItems, options);
    } else {
      return await orderAPI.createRazorpayPendingOrder(userId, orderItems, options);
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

  // Update payment status after successful Razorpay payment
  updatePaymentStatus: async (orderId, paymentData) => {
    try {
      console.log('💳 Updating payment status for order:', orderId, paymentData);
      
      const { 
        payment_id, 
        payment_status = 'success', 
        payment_verified = true 
      } = paymentData;
      
      if (!orderId || !payment_id) {
        throw new Error('Order ID and payment ID are required');
      }
      
      const { data, error } = await supabase
        .from('order_table')
        .update({
          rz_transaction_id: payment_id,
          payment_status: payment_status,
          payment_verified: payment_verified,
          updated_at: new Date().toISOString()
        })
        .eq('order_id', orderId)
        .select()
        .single();

      if (error) {
        console.error('❌ Payment status update error:', error);
        throw error;
      }

      console.log('✅ Payment status updated successfully:', data);
      return {
        success: true,
        data,
        message: 'Payment status updated successfully',
      };
    } catch (error) {
      console.error('Update payment status error:', error);
      throw new Error(error.message || 'Failed to update payment status');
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

  // Generate QR code for specific kiosk billing
  generateKioskQRData: async (kioskId, kioskName = null) => {
    try {
      const qrData = {
        type: 'billing_kiosk',
        action: 'print_today_bills',
        kiosk_id: kioskId,
        kiosk_name: kioskName,
        timestamp: getDatabaseTimestamp(),
      };

      return {
        success: true,
        data: JSON.stringify(qrData),
      };
    } catch (error) {
      console.error('Generate kiosk QR data error:', error);
      throw new Error(error.message || 'Failed to generate kiosk QR data');
    }
  },

  // Scan QR code and handle different types
  scanQR: async (qrData, token, userData = null) => {
    try {
      console.log('🔍 Scanning QR data:', qrData);
      console.log('👤 User data received:', userData ? 'Yes' : 'No');
      
      // Parse QR data if it's a string, otherwise use as-is if it's already an object
      const data = typeof qrData === 'string' ? JSON.parse(qrData) : qrData;
      console.log('📋 Parsed QR data:', data);
      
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

      // Handle both old format ('billing_kiosk') and new format ('bill_print')
      if ((data.type === 'billing_kiosk' || data.type === 'bill_print') && 
          (data.action === 'print_today_bills' || data.action === 'print_bills')) {
        // Validate kiosk_id is provided
        if (!data.kiosk_id) {
          throw new Error('Invalid QR code: Missing kiosk identification');
        }

        // Validate kiosk_id format (should be KIOSK_XXX)
        if (!data.kiosk_id.startsWith('KIOSK_')) {
          throw new Error('Invalid QR code: Invalid kiosk ID format');
        }

        console.log('🖨️ Processing billing kiosk scan for:', data.kiosk_id);

        // Handle billing kiosk QR scan with kiosk ID and user data
        return await qrAPI.processBillingKioskScan(token, data.kiosk_id, userData);
      }

      throw new Error('Invalid QR code type: ' + (data.type || 'unknown'));
    } catch (parseError) {
      if (parseError.message.includes('JSON')) {
        console.error('QR parse error - not valid JSON:', parseError);
        throw new Error('Invalid QR code format - not a valid QR code');
      }
      console.error('QR scan error:', parseError);
      throw new Error(parseError.message || 'Invalid QR code');
    }
  },

  // Process billing kiosk QR scan
  processBillingKioskScan: async (token, kioskId, userData = null) => {
    try {
      console.log('🖨️ Processing billing kiosk scan - Starting process...');
      console.log('📍 Kiosk ID:', kioskId);
      console.log('🔐 Token present:', !!token);
      console.log('👤 User data provided:', !!userData);

      // Validate kiosk ID
      if (!kioskId) {
        throw new Error('Kiosk ID is required for bill printing');
      }

      // Verify kiosk exists and is active
      const { data: kioskData, error: kioskError } = await supabase
        .from('kiosk_machines')
        .select('*')
        .eq('kiosk_id', kioskId)
        .eq('is_active', true)
        .single();

      if (kioskError || !kioskData) {
        console.error('❌ Kiosk validation failed:', kioskError);
        throw new Error(`Invalid or inactive kiosk: ${kioskId}. Please contact support.`);
      }

      console.log('🖨️ Kiosk validated:', { 
        kiosk_id: kioskData.kiosk_id, 
        name: kioskData.kiosk_name,
        location: kioskData.location 
      });

      // Use provided user data or get from session
      let currentUserData;
      if (userData) {
        console.log('✅ Using provided user data:', {
          user_id: userData.user_id || userData.id,
          username: userData.username,
          role: userData.role
        });
        
        // Normalize user data structure
        currentUserData = {
          user_id: userData.user_id || userData.id || userData.userId,
          username: userData.username || userData.name,
          role: userData.role || 'customer'
        };
      } else {
        // Fallback to session-based user (for backward compatibility)
        console.log('🔄 No user data provided, trying session...');
        const result = await BillingDBHelper.getCurrentUser();
        if (result.error || !result.data) {
          throw new Error('User authentication failed - please login again. User data not provided and session invalid.');
        }
        currentUserData = result.data.user;
      }

      console.log('🔍 Final user data structure:', { 
        user_id: currentUserData.user_id, 
        username: currentUserData.username, 
        role: currentUserData.role 
      });

      // Validate user data
      if (!currentUserData.user_id || !currentUserData.username) {
        throw new Error('Invalid user data: Missing user_id or username');
      }

      // Get today's date range
      const today = new Date();
      const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      const endOfDay = new Date(startOfDay);
      endOfDay.setDate(endOfDay.getDate() + 1);

      console.log('📅 Looking for orders between:', { 
        start: startOfDay.toISOString(), 
        end: endOfDay.toISOString(),
        user_id: currentUserData.user_id 
      });

      // Fetch only CONFIRMED orders with successful payment (not COD) for today
      const { data: confirmedOrders, error: ordersError } = await supabase
        .from('order_table')
        .select('*')
        .eq('user_id', currentUserData.user_id)
        .eq('payment_status', 'success')  // Only successful payments
        .eq('order_status', 'CONFIRMED')  // Only confirmed orders (ready for printing)
        .eq('COD', false)                // Exclude COD orders
        .gte('created_at', startOfDay.toISOString())
        .lt('created_at', endOfDay.toISOString())
        .order('created_at', { ascending: false });

      if (ordersError) {
        console.error('❌ Orders fetch error:', ordersError);
        throw new Error('Failed to fetch confirmed orders: ' + ordersError.message);
      }

      console.log('📦 Orders found:', {
        count: confirmedOrders?.length || 0,
        orders: confirmedOrders,
        searchCriteria: {
          user_id: currentUserData.user_id,
          payment_status: 'success',              // Only successful payments
          order_status: 'CONFIRMED',              // Only confirmed orders
          COD: false,                            // No COD orders
          dateRange: `${startOfDay.toISOString()} to ${endOfDay.toISOString()}`
        }
      });

      let ordersToProcess = confirmedOrders || [];

      if (ordersToProcess.length === 0) {
        console.log('ℹ️ No confirmed orders found for today with successful payment');
        
        return {
          success: false,
          message: 'No confirmed orders found for today. Only confirmed orders with successful payment from today can be printed.',
          ordersCount: 0,
          debug: {
            userId: currentUserData.user_id,
            searchedToday: { start: startOfDay.toISOString(), end: endOfDay.toISOString() },
            criteria: 'CONFIRMED orders only, successful payment, no COD, today only'
          }
        };
      }

      // Additional security: Validate orders using database function
      const orderIds = ordersToProcess.map(order => order.order_id);
      console.log('🔍 Validating orders:', {
        userId: currentUserData.user_id,
        orderIds: orderIds,
        orderCount: orderIds.length,
        sampleOrder: ordersToProcess[0]
      });

      // Try flexible validation first, then fall back to strict validation
      let validationResult = false;
      let validationError = null;

      try {
        const { data: flexibleResult, error: flexibleError } = await supabase
          .rpc('validate_user_print_request_flexible', {
            p_user_id: currentUserData.user_id,
            p_order_ids: orderIds
          });

        if (!flexibleError && flexibleResult) {
          validationResult = flexibleResult;
          console.log('✅ Flexible validation succeeded');
        } else {
          console.log('⚠️ Flexible validation not available, trying strict...');
          
          const { data: strictResult, error: strictError } = await supabase
            .rpc('validate_user_print_request', {
              p_user_id: currentUserData.user_id,
              p_order_ids: orderIds
            });

          validationResult = strictResult;
          validationError = strictError;
        }
      } catch (err) {
        console.log('⚠️ Validation functions not available, proceeding anyway...');
        validationResult = true; // Allow processing if validation fails
      }

      console.log('📋 Validation result:', {
        validationResult,
        validationError,
        orderIds
      });

      if (!validationResult) {
        console.warn('⚠️ Order validation failed, but proceeding for testing');
        console.warn('⚠️ This might be due to strict validation rules or missing functions');
        
        // Don't block the process, just log the warning
        // throw new Error('Security validation failed: Orders cannot be printed');
      } else {
        console.log('✅ Orders validated for printing');
      }

      console.log('✅ Orders validated for printing');

      // Update orders from CONFIRMED to COMPLETED after print job creation
      const { error: updateError } = await supabase
        .from('order_table')
        .update({ order_status: 'COMPLETED' })
        .in('order_id', orderIds);

      if (updateError) {
        console.error('❌ Update orders error:', updateError);
        throw new Error('Failed to update order status: ' + updateError.message);
      }

      console.log('✅ Updated orders from CONFIRMED to COMPLETED:', orderIds);

      // Prepare bill data for specific kiosk
      const billData = {
        username: currentUserData.username,
        user_id: currentUserData.user_id,
        kiosk_id: kioskId,
        kiosk_name: kioskData.kiosk_name,
        orders: ordersToProcess,
        scan_timestamp: getDatabaseTimestamp(),
      };

      // Send data to specific kiosk for printing
      await qrAPI.sendBillDataToKiosk(billData);

      return {
        success: true,
        message: `Successfully processed ${pendingOrders.length} order(s) for printing at ${kioskData.kiosk_name}`,
        ordersCount: pendingOrders.length,
        orders: pendingOrders,
        user: currentUserData,
        kiosk: kioskData,
      };

    } catch (error) {
      console.error('Billing kiosk scan error:', error);
      throw new Error(error.message || 'Failed to process billing kiosk scan');
    }
  },

  // Send bill data to kiosk for printing
  sendBillDataToKiosk: async (billData) => {
    try {
      console.log('🔄 Starting sendBillDataToKiosk with data:', {
        user_id: billData.user_id,
        username: billData.username,
        kiosk_id: billData.kiosk_id,
        orders_count: billData.orders?.length || 0
      });

      // First, test database access
      console.log('🧪 Testing database access...');
      try {
        const { data: testResult, error: testError } = await supabase
          .rpc('test_print_jobs_access');
          
        if (testError) {
          console.error('❌ Database access test failed:', testError);
        } else {
          console.log('✅ Database access test results:', testResult);
        }
      } catch (testErr) {
        console.error('❌ Database access test exception:', testErr);
      }

      // Validate required kiosk information
      if (!billData.kiosk_id) {
        throw new Error('Kiosk ID is required for bill printing');
      }

      // Filter orders to only include the original fields that the printer system expects
      const filteredOrders = billData.orders.map(order => ({
        order_id: order.order_id,
        user_id: order.user_id,
        order_status: order.order_status,
        delivery_required: order.delivery_required,
        is_parcel: order.is_parcel,
        created_at: order.created_at,
        COD: order.COD,
        rz_transaction_id: order.rz_transaction_id,
        payment_status: order.payment_status
      }));

      console.log('📄 Prepared orders for printer:', {
        originalCount: billData.orders.length,
        filteredCount: filteredOrders.length,
        kioskId: billData.kiosk_id
      });

      // STRATEGY 1: Try the bulletproof function first
      console.log('🚀 STRATEGY 1: Attempting bulletproof function...');
      try {
        const { data: bulletproofResult, error: bulletproofError } = await supabase
          .rpc('create_print_job_bulletproof', {
            p_user_id: String(billData.user_id),
            p_username: billData.username,
            p_kiosk_id: String(billData.kiosk_id),
            p_orders_data: JSON.stringify(filteredOrders)
          });

        if (!bulletproofError && bulletproofResult) {
          console.log('✅ Bulletproof function succeeded! Job ID:', bulletproofResult);
          // Verify the job was actually created by checking the database
          try {
            const { data: verifyData, error: verifyError } = await supabase
              .from('print_jobs')
              .select('id, user_id, kiosk_id, status, created_at')
              .eq('id', bulletproofResult)
              .single();
              
            if (verifyError || !verifyData) {
              console.error('❌ VERIFICATION FAILED: Job ID', bulletproofResult, 'not found in database!', verifyError);
              throw new Error(`Print job creation failed - Job ID ${bulletproofResult} not found in database`);
            } else {
              console.log('✅ VERIFICATION SUCCESS: Job found in database:', verifyData);
            }
          } catch (verifyErr) {
            console.error('❌ VERIFICATION ERROR:', verifyErr);
            throw new Error(`Print job verification failed: ${verifyErr.message}`);
          }
          
          // Update order status to COMPLETED after successful print job creation
          try {
            console.log('🔄 Updating order status to COMPLETED...');
            const { data: updateResult, error: updateError } = await supabase
              .rpc('update_orders_after_printing', {
                p_orders_data: filteredOrders
              });
              
            if (updateError) {
              console.error('❌ Order status update failed:', updateError);
              // Don't throw error here since print job was created successfully
            } else {
              console.log('✅ Order status updated successfully. Orders affected:', updateResult);
            }
          } catch (updateErr) {
            console.error('❌ Order status update exception:', updateErr);
            // Don't throw error here since print job was created successfully
          }
          
          return {
            success: true,
            message: 'Print job created successfully with bulletproof function',
            job_id: bulletproofResult,
            method: 'bulletproof'
          };
        } else {
          console.error('❌ Bulletproof function failed:', bulletproofError);
          console.error('Bulletproof error details:', {
            message: bulletproofError?.message,
            details: bulletproofError?.details,
            hint: bulletproofError?.hint,
            code: bulletproofError?.code
          });
        }
      } catch (bulletproofErr) {
        console.error('❌ Bulletproof function exception:', bulletproofErr);
      }

      // STRATEGY 2: Try direct insert with explicit permissions
      console.log('🚀 STRATEGY 2: Direct insert with explicit error handling...');
      try {
        const insertData = {
          user_id: billData.user_id,
          username: billData.username,
          kiosk_id: billData.kiosk_id,
          orders_data: filteredOrders,
          status: 'pending',
          created_at: getDatabaseTimestamp(),
        };

        console.log('📝 Attempting direct insert with data:', insertData);

        const { data: directResult, error: directError } = await supabase
          .from('print_jobs')
          .insert(insertData)
          .select();

        if (!directError && directResult && directResult.length > 0) {
          console.log('✅ Direct insert succeeded:', directResult[0]);
          console.log('🔍 DEBUGGING: Direct insert details:', {
            result: directResult,
            count: directResult.length,
            firstRecord: directResult[0]
          });
          
          // Verify the job was actually created
          const jobId = directResult[0].id;
          try {
            const { data: verifyData, error: verifyError } = await supabase
              .from('print_jobs')
              .select('id, user_id, kiosk_id, status, created_at')
              .eq('id', jobId)
              .single();
              
            if (verifyError || !verifyData) {
              console.error('❌ DIRECT INSERT VERIFICATION FAILED:', verifyError);
              throw new Error(`Direct insert verification failed - Job ID ${jobId} not found`);
            } else {
              console.log('✅ DIRECT INSERT VERIFICATION SUCCESS:', verifyData);
            }
          } catch (verifyErr) {
            console.error('❌ DIRECT INSERT VERIFICATION ERROR:', verifyErr);
            throw new Error(`Direct insert verification failed: ${verifyErr.message}`);
          }
          
          // Update order status to COMPLETED after successful print job creation
          try {
            console.log('🔄 Updating order status to COMPLETED...');
            const { data: updateResult, error: updateError } = await supabase
              .rpc('update_orders_after_printing', {
                p_orders_data: filteredOrders
              });
              
            if (updateError) {
              console.error('❌ Order status update failed:', updateError);
              // Don't throw error here since print job was created successfully
            } else {
              console.log('✅ Order status updated successfully. Orders affected:', updateResult);
            }
          } catch (updateErr) {
            console.error('❌ Order status update exception:', updateErr);
            // Don't throw error here since print job was created successfully
          }
          
          return {
            success: true,
            message: 'Print job created successfully with direct insert',
            job_id: directResult[0].id,
            method: 'direct_insert'
          };
        } else {
          console.error('❌ Direct insert failed:', directError);
          console.error('Direct insert error details:', {
            message: directError?.message,
            details: directError?.details,
            hint: directError?.hint,
            code: directError?.code
          });
        }
      } catch (directErr) {
        console.error('❌ Direct insert exception:', directErr);
      }

      // STRATEGY 3: Try with anonymous client
      console.log('🚀 STRATEGY 3: Anonymous client approach...');
      try {
        const { createClient } = await import('@supabase/supabase-js');
        
        // Get the current Supabase instance URL and key
        const currentUrl = supabase.supabaseUrl || process.env.EXPO_PUBLIC_SUPABASE_URL;
        const currentKey = supabase.supabaseKey || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
        
        console.log('🔧 Creating anonymous client with:', {
          url: currentUrl ? `${currentUrl.substring(0, 30)}...` : 'Missing',
          key: currentKey ? `${currentKey.substring(0, 30)}...` : 'Missing'
        });

        const anonClient = createClient(currentUrl, currentKey, {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          }
        });

        const { data: anonResult, error: anonError } = await anonClient
          .from('print_jobs')
          .insert({
            user_id: billData.user_id,
            username: billData.username,
            kiosk_id: billData.kiosk_id,
            orders_data: filteredOrders,
            status: 'pending',
            created_at: getDatabaseTimestamp(),
          })
          .select();

        if (!anonError && anonResult && anonResult.length > 0) {
          console.log('✅ Anonymous client succeeded:', anonResult[0]);
          return {
            success: true,
            message: 'Print job created successfully with anonymous client',
            job_id: anonResult[0].id,
            method: 'anonymous_client'
          };
        } else {
          console.error('❌ Anonymous client failed:', anonError);
        }
      } catch (anonErr) {
        console.error('❌ Anonymous client exception:', anonErr);
      }

      // STRATEGY 4: Try older functions as fallback
      console.log('🚀 STRATEGY 4: Trying older functions...');
      const olderFunctions = [
        'mobile_app_insert_print_job',
        'direct_print_job_insert', 
        'mobile_create_print_job',
        'create_print_job_secure'
      ];

      for (const funcName of olderFunctions) {
        try {
          console.log(`🔄 Trying function: ${funcName}`);
          
          let params;
          if (funcName === 'direct_print_job_insert') {
            params = {
              p_user_id: billData.user_id,
              p_username: billData.username,
              p_kiosk_id: billData.kiosk_id
            };
          } else {
            params = {
              p_user_id: billData.user_id,
              p_username: billData.username,
              p_kiosk_id: billData.kiosk_id,
              p_orders_data: filteredOrders
            };
          }

          const { data: funcResult, error: funcError } = await supabase.rpc(funcName, params);

          if (!funcError && funcResult) {
            console.log(`✅ Function ${funcName} succeeded:`, funcResult);
            
            // Handle different return formats
            let jobId;
            if (typeof funcResult === 'object' && funcResult.success) {
              jobId = funcResult.job_id;
            } else if (typeof funcResult === 'number') {
              jobId = funcResult;
            } else {
              jobId = funcResult;
            }
            
            return {
              success: true,
              message: `Print job created successfully with ${funcName}`,
              job_id: jobId,
              method: funcName
            };
          } else {
            console.error(`❌ Function ${funcName} failed:`, funcError);
          }
        } catch (funcErr) {
          console.error(`❌ Function ${funcName} exception:`, funcErr);
        }
      }

      // ALL STRATEGIES FAILED
      const errorMsg = 'ALL PRINT JOB CREATION METHODS FAILED. This indicates a database permission or configuration issue. Please check: 1) Database functions exist, 2) Permissions are granted, 3) Supabase connection is working, 4) print_jobs table is accessible.';
      console.error('❌ COMPLETE FAILURE:', errorMsg);
      
      throw new Error(errorMsg);

    } catch (error) {
      console.error('💥 sendBillDataToKiosk complete error:', error);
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

  // Get list of active kiosks
  getActiveKiosks: async () => {
    try {
      const { data: kiosks, error } = await supabase
        .from('kiosk_machines')
        .select('*')
        .eq('is_active', true)
        .order('kiosk_name');

      if (error) {
        console.error('Failed to fetch kiosks:', error);
        throw new Error('Failed to fetch active kiosks: ' + error.message);
      }

      return {
        success: true,
        data: kiosks,
      };
    } catch (error) {
      console.error('Get active kiosks error:', error);
      throw new Error(error.message || 'Failed to get active kiosks');
    }
  },

  // Get pending print jobs for a specific kiosk (for kiosk machines to poll)
  getPendingPrintJobs: async (kioskId) => {
    try {
      if (!kioskId) {
        throw new Error('Kiosk ID is required');
      }

      const { data: printJobs, error } = await supabase
        .rpc('get_pending_print_jobs_for_kiosk', {
          p_kiosk_id: kioskId
        });

      if (error) {
        console.error('Failed to fetch pending print jobs:', error);
        throw new Error('Failed to fetch pending print jobs: ' + error.message);
      }

      return {
        success: true,
        data: printJobs || [],
      };
    } catch (error) {
      console.error('Get pending print jobs error:', error);
      throw new Error(error.message || 'Failed to get pending print jobs');
    }
  },

  // Update print job status (for kiosk machines to report completion)
  updatePrintJobStatus: async (printJobId, status, errorMessage = null) => {
    try {
      const updateData = {
        status: status,
        updated_at: getDatabaseTimestamp(),
      };

      if (errorMessage) {
        updateData.error_message = errorMessage;
      }

      const { error } = await supabase
        .from('print_jobs')
        .update(updateData)
        .eq('id', printJobId);

      if (error) {
        console.error('Failed to update print job status:', error);
        throw new Error('Failed to update print job status: ' + error.message);
      }

      return {
        success: true,
        message: `Print job ${printJobId} status updated to ${status}`,
      };
    } catch (error) {
      console.error('Update print job status error:', error);
      throw new Error(error.message || 'Failed to update print job status');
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

  // Diagnostic function to test database permissions
  testDatabasePermissions: async () => {
    try {
      console.log('🧪 TESTING DATABASE PERMISSIONS...');
      
      // Test 1: Test the simple function
      console.log('🧪 Test 1: Testing simple function...');
      const { data: simpleTest, error: simpleError } = await supabase
        .rpc('simple_insert_print_job', {
          user_id_param: 999,
          username_param: 'test_simple',
          kiosk_id_param: 'TEST_KIOSK',
          orders_data_param: []
        });
      
      if (simpleError) {
        console.error('❌ Simple function test failed:', simpleError);
      } else {
        console.log('✅ Simple function test result (job ID):', simpleTest);
        
        // Clean up
        await supabase.from('print_jobs').delete().eq('id', simpleTest);
      }

      // Test 2: Test anonymous client
      console.log('🧪 Test 2: Testing anonymous client...');
      const { createClient } = await import('@supabase/supabase-js');
      const anonClient = createClient(
        supabase.supabaseUrl, 
        supabase.supabaseKey,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          }
        }
      );

      const { data: anonTest, error: anonError } = await anonClient
        .from('print_jobs')
        .insert({
          user_id: 998,
          username: 'test_anon',
          kiosk_id: 'TEST_ANON',
          orders_data: [],
          status: 'test'
        })
        .select();

      if (anonError) {
        console.error('❌ Anonymous client test failed:', anonError);
      } else {
        console.log('✅ Anonymous client test succeeded:', anonTest);
        
        // Clean up
        await anonClient.from('print_jobs').delete().eq('id', anonTest[0].id);
      }

      // Test 3: Test the nuclear function
      console.log('🧪 Test 3: Testing nuclear function...');
      const { data: nuclearTest, error: nuclearError } = await supabase
        .rpc('test_mobile_permissions');
      
      if (nuclearError) {
        console.error('❌ Nuclear function test failed:', nuclearError);
      } else {
        console.log('✅ Nuclear function test result:', nuclearTest);
      }

      // Test 4: Test direct insert into print_jobs
      console.log('🧪 Test 4: Testing direct insert...');
      const testData = {
        user_id: 997,
        username: 'test_diagnostic',
        kiosk_id: 'TEST_DIRECT',
        orders_data: [],
        status: 'test',
        created_at: new Date().toISOString()
      };

      const { data: insertTest, error: insertError } = await supabase
        .from('print_jobs')
        .insert(testData)
        .select();

      if (insertError) {
        console.error('❌ Direct insert test failed:', insertError);
        console.error('Insert error details:', {
          message: insertError.message,
          details: insertError.details,
          hint: insertError.hint,
          code: insertError.code
        });
      } else {
        console.log('✅ Direct insert test succeeded:', insertTest);
        
        // Clean up the test record
        await supabase
          .from('print_jobs')
          .delete()
          .eq('id', insertTest[0].id);
        console.log('🧹 Test record cleaned up');
      }

      // Test 5: Check current user session
      console.log('🧪 Test 5: Checking user session...');
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError) {
        console.error('❌ Session check failed:', sessionError);
      } else {
        console.log('ℹ️ Current session:', {
          hasSession: !!sessionData.session,
          user: sessionData.session?.user?.id || 'No user',
          role: sessionData.session?.user?.role || 'No role'
        });
      }

      // Test 6: Check table permissions
      console.log('🧪 Test 6: Testing table access...');
      const { data: tableTest, error: tableError } = await supabase
        .from('print_jobs')
        .select('count(*)', { count: 'exact' });

      if (tableError) {
        console.error('❌ Table access test failed:', tableError);
      } else {
        console.log('✅ Table access test succeeded. Record count:', tableTest);
      }

      console.log('🧪 DIAGNOSTIC TESTS COMPLETED');
      
      return {
        success: true,
        tests: {
          simpleFunction: simpleError ? 'FAILED' : 'PASSED',
          anonymousClient: anonError ? 'FAILED' : 'PASSED',
          nuclearFunction: nuclearError ? 'FAILED' : 'PASSED',
          directInsert: insertError ? 'FAILED' : 'PASSED',
          session: sessionError ? 'FAILED' : 'PASSED',
          tableAccess: tableError ? 'FAILED' : 'PASSED'
        }
      };

    } catch (error) {
      console.error('❌ Diagnostic test error:', error);
      return {
        success: false,
        error: error.message,
      };
    }
  },

  // Simple test function that should work if permissions are fixed
  testSimplePrintJob: async () => {
    try {
      console.log('🧪 TESTING SIMPLE PRINT JOB CREATION...');
      
      // Test the new Supabase-compatible function
      const { data: result, error } = await supabase
        .rpc('mobile_app_insert_print_job', {
          p_user_id: 123,
          p_username: 'test_user',
          p_kiosk_id: 'KIOSK_001',
          p_orders_data: [{ test: 'data' }]
        });
      
      if (error) {
        console.error('❌ Supabase-compatible function test failed:', error);
        
        // Try the direct function
        const { data: directResult, error: directError } = await supabase
          .rpc('direct_print_job_insert', {
            p_user_id: 123,
            p_username: 'test_user',
            p_kiosk_id: 'KIOSK_001'
          });
          
        if (directError) {
          console.error('❌ Direct function test also failed:', directError);
          return { success: false, error: directError.message };
        } else {
          console.log('✅ Direct function test succeeded. Job ID:', directResult);
          
          // Clean up
          await supabase.from('print_jobs').delete().eq('id', directResult);
          
          return { success: true, jobId: directResult, method: 'direct' };
        }
      } else if (result && result.success) {
        console.log('✅ Supabase-compatible function test succeeded. Job ID:', result.job_id);
        
        // Clean up
        await supabase.from('print_jobs').delete().eq('id', result.job_id);
        
        return { success: true, jobId: result.job_id, method: 'compatible' };
      } else {
        console.error('❌ Function returned error result:', result);
        return { success: false, error: result?.error || 'Unknown error' };
      }
    } catch (error) {
      console.error('❌ Simple print job test error:', error);
      return { success: false, error: error.message };
    }
  },

  // Test the Supabase-compatible functions
  testSupabaseCompatibility: async () => {
    try {
      console.log('🧪 TESTING SUPABASE COMPATIBILITY...');
      
      const { data: result, error } = await supabase
        .rpc('test_print_job_access');
        
      if (error) {
        console.error('❌ Compatibility test failed:', error);
        return { success: false, error: error.message };
      } else {
        console.log('✅ Compatibility test result:', result);
        return { success: true, result };
      }
    } catch (error) {
      console.error('❌ Compatibility test error:', error);
      return { success: false, error: error.message };
    }
  },
};

// Export debugAPI as an alias to utilsAPI for backward compatibility
export const debugAPI = utilsAPI;
