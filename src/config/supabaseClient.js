import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { getDatabaseTimestamp } from '../utils/timezoneUtils';
import { Config } from './appConfig';

// Use the centralized config
const SUPABASE_URL = Config.SUPABASE_URL;
const SUPABASE_ANON_KEY = Config.SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_ROLE_KEY = Config.SUPABASE_SERVICE_ROLE_KEY;
const JWT_SECRET = Config.JWT_SECRET;

console.log('🔧 Supabase Config:', {
  url: SUPABASE_URL ? `${SUPABASE_URL.substring(0, 30)}...` : 'Missing',
  key: SUPABASE_ANON_KEY ? `${SUPABASE_ANON_KEY.substring(0, 30)}...` : 'Missing'
});

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  throw new Error('Missing Supabase environment variables. Please check your .env file.');
}

// Custom storage implementation using SecureStore for better security
const ExpoSecureStoreAdapter = {
  getItem: (key) => {
    return SecureStore.getItemAsync(key);
  },
  setItem: (key, value) => {
    SecureStore.setItemAsync(key, value);
  },
  removeItem: (key) => {
    SecureStore.deleteItemAsync(key);
  },
};

// Create Supabase client with custom configuration
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  realtime: {
    enabled: true, // Enable real-time features for order updates
  },
});

// Debug logging for supabase client
console.log('🔧 Supabase Client Created:', {
  hasAuth: !!supabase?.auth,
  hasSignInWithOAuth: !!supabase?.auth?.signInWithOAuth,
  authMethods: supabase?.auth ? Object.keys(supabase.auth).slice(0, 5) : 'No auth object'
});

export default supabase;

// Create a service role client for administrative operations (like updating dish quantities)
const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

// Database helper class
export class BillingDBHelper {
  
  // Hash password using Expo Crypto
  static async hashPassword(password) {
    try {
      const hash = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        password,
        { encoding: Crypto.CryptoEncoding.HEX }
      );
      return hash;
    } catch (error) {
      console.error('Password hashing error:', error);
      throw new Error('Failed to hash password');
    }
  }

  // Create user
  static async createUser(username, password, role = 'customer') {
    try {
      console.log('🔐 CreateUser called with:', { username, role, password: password ? 'PROVIDED' : 'NOT PROVIDED' });
      
      // Clean username input (keep original case for display, but check lowercase for uniqueness)
      const cleanUsername = String(username).trim();
      const usernameForCheck = cleanUsername.toLowerCase();
      
      console.log('🔍 Checking if username exists:', usernameForCheck);
      
      // Check if user exists (case-insensitive check)
      const { data: existingUsers } = await supabase
        .from('user_table')
        .select('username')
        .ilike('username', usernameForCheck);

      if (existingUsers && existingUsers.length > 0) {
        console.log('❌ Username already exists:', existingUsers[0].username);
        return { error: 'Username already exists. Please choose a different username.', data: null };
      }

      // Hash password
      const hashedPassword = await this.hashPassword(password);
      console.log('🔐 Password hashed successfully');

      // Create new user with original case username
      const { data: newUser, error: insertError } = await supabase
        .from('user_table')
        .insert([
          {
            username: cleanUsername, // Store with original case
            password: hashedPassword,
            role,
            user_type: 1, // Default to Day Scholar (1)
            created_at: getDatabaseTimestamp()
          }
        ])
        .select('user_id, username, name, role, user_type, created_at')
        .single();

      if (insertError) {
        console.error('❌ User creation failed:', insertError);
        return { error: insertError.message, data: null };
      }

      console.log('✅ User created successfully:', newUser.username);

      // Create access token
      const accessToken = await this.generateAccessToken(newUser.user_id);

      // Store login session
      await SecureStore.setItemAsync('userToken', accessToken);
      await SecureStore.setItemAsync('userData', JSON.stringify({
        ...newUser,
        loginTime: getDatabaseTimestamp()
      }));

      return {
        data: {
          user: {
            user_id: newUser.user_id,
            username: newUser.username,
            name: newUser.name, // Add name field for display
            role: newUser.role,
            user_type: newUser.user_type, // Add user_type field
            createdAt: newUser.created_at
          },
          token: accessToken
        },
        error: null
      };
    } catch (error) {
      console.error('Create user error:', error);
      return { error: error.message, data: null };
    }
  }

  // Sign in user
  static async signInUser(usernameOrEmail, password) {
    try {
      console.log('🔐 SignIn attempt for:', usernameOrEmail);
      
      if (!usernameOrEmail || !password) {
        return { error: 'Username and password are required', data: null };
      }

      // Clean input 
      const loginField = String(usernameOrEmail).trim();
      
      console.log('🔍 Looking for user with username:', loginField);

      // First, get the user by username (case-insensitive)
      const { data: users, error: queryError } = await supabase
        .from('user_table')
        .select('*')
        .ilike('username', loginField);

      if (queryError || !users || users.length === 0) {
        console.error('❌ User not found:', queryError?.message || 'Username not found');
        return { error: 'Invalid username or password', data: null };
      }

      const user = users[0]; // Get the first matching user

      if (queryError || !user) {
        console.error('❌ User not found:', queryError?.message || 'Username not found');
        return { error: 'Invalid username or password', data: null };
      }

      console.log('✅ User found:', user.username, 'Now checking password...');

      // Hash the provided password and compare with stored password
      const hashedPassword = await this.hashPassword(password);
      console.log('🔐 Password hashed for comparison');
      console.log('🔐 Stored hash:', user.password);
      console.log('🔐 Computed hash:', hashedPassword);

      if (user.password !== hashedPassword) {
        console.error('❌ Password mismatch');
        return { error: 'Invalid username or password', data: null };
      }

      console.log('✅ User authenticated successfully:', user.username);

      // Create access token
      const accessToken = await this.generateAccessToken(user.user_id);

      // Store login session
      await SecureStore.setItemAsync('userToken', accessToken);
      await SecureStore.setItemAsync('userData', JSON.stringify({
        ...user,
        loginTime: getDatabaseTimestamp()
      }));

      return {
        data: {
          user: {
            user_id: user.user_id,
            username: user.username,
            name: user.name, // Add name field for display
            role: user.role,
            user_type: user.user_type, // Add user_type field
            createdAt: user.created_at
          },
          token: accessToken
        },
        error: null
      };
    } catch (error) {
      console.error('Sign in error:', error);
      return { error: error.message, data: null };
    }
  }

  // Generate access token
  static async generateAccessToken(userId) {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 15);
    return `token_${userId}_${timestamp}_${random}`;
  }

  // Get current user
  static async getCurrentUser() {
    try {
      const token = await SecureStore.getItemAsync('userToken');
      const userData = await SecureStore.getItemAsync('userData');

      if (!token || !userData) {
        return { data: null, error: 'No active session' };
      }

      const user = JSON.parse(userData);
      
      // Verify user still exists in database
      const { data: dbUser, error: verifyError } = await supabase
        .from('user_table')
        .select('user_id, username, name, role, user_type, created_at')
        .eq('user_id', user.user_id)
        .single();

      if (verifyError || !dbUser) {
        // User no longer exists, clear session
        await this.signOutUser();
        return { data: null, error: 'Session expired' };
      }

      return {
        data: {
          user: {
            user_id: dbUser.user_id,
            username: dbUser.username,
            name: dbUser.name, // Add name field for display
            role: dbUser.role,
            user_type: dbUser.user_type, // Add user_type field
            createdAt: dbUser.created_at
          },
          token
        },
        error: null
      };
    } catch (error) {
      console.error('Get current user error:', error);
      return { data: null, error: error.message };
    }
  }

  // Sign out user
  static async signOutUser() {
    try {
      await SecureStore.deleteItemAsync('userToken');
      await SecureStore.deleteItemAsync('userData');

      return { data: 'Success', error: null };
    } catch (error) {
      console.error('Sign out error:', error);
      return { data: null, error: error.message };
    }
  }

  // Create order - Enhanced for COD support
  static async createOrder(userId, orderItems, isParcel = false, deliveryRequired = false, options = {}) {
    try {
      console.log('🏗️ BillingDBHelper.createOrder called with:', {
        userId,
        orderItemsCount: orderItems.length,
        isParcel,
        deliveryRequired,
        options
      });

      // Determine if this is a COD order
      const isCODOrder = options.COD === true || options.paymentMethod === 'COD';
      
      // For COD orders, verify eligibility
      if (isCODOrder) {
        console.log('🔍 Verifying COD eligibility...');
        
        // Get user data to check type
        const { data: userData, error: userError } = await supabase
          .from('user_table')
          .select('user_type')
          .eq('user_id', userId)
          .single();
        
        if (userError) {
          console.error('❌ Error fetching user data:', userError);
          return { data: null, error: 'Failed to verify user information' };
        }
        
        // Only Girls Hosteller (type 3) can use COD
        if (userData.user_type !== 3) {
          console.log('🚫 COD not allowed for user type:', userData.user_type);
          return { data: null, error: 'COD is only available for Girls Hosteller' };
        }
        
        // Check time eligibility (after 5:30 PM IST)
        const now = new Date();
        const utcTime = now.getTime() + (now.getTimezoneOffset() * 60000);
        const istOffset = 5.5; // IST is UTC+5:30
        const istTime = new Date(utcTime + (istOffset * 3600000));
        
        const currentHour = istTime.getHours();
        const currentMinute = istTime.getMinutes();
        const isAfter530PM = currentHour > 17 || (currentHour === 17 && currentMinute >= 30);
        
        console.log('🕐 COD Time Check:', {
          currentIST: istTime.toString(),
          currentTime: `${currentHour}:${currentMinute.toString().padStart(2, '0')}`,
          isAfter530PM
        });
        
        if (!isAfter530PM) {
          console.log('🚫 COD not allowed: Before 5:30 PM');
          return { data: null, error: 'COD is only available after 5:30 PM IST' };
        }
        
        console.log('✅ COD eligibility verified');
      }
      
      // Get user data to check type for automatic parcel setting
      const { data: userData, error: userError } = await supabase
        .from('user_table')
        .select('user_type')
        .eq('user_id', userId)
        .single();
      
      if (userError) {
        console.error('❌ Error fetching user data:', userError);
        return { data: null, error: 'Failed to verify user information' };
      }
      
      // Get current IST time for user_type 3 logic
      const now = new Date();
      const utcTime = now.getTime() + (now.getTimezoneOffset() * 60000);
      const istOffset = 5.5; // IST is UTC+5:30
      const istTime = new Date(utcTime + (istOffset * 3600000));
      
      const currentHour = istTime.getHours();
      const currentMinute = istTime.getMinutes();
      const isAfter530PM = currentHour > 17 || (currentHour === 17 && currentMinute >= 30);
      
      console.log(`🕐 Current IST time: ${istTime.getHours()}:${istTime.getMinutes().toString().padStart(2, '0')}, After 5:30 PM: ${isAfter530PM}`);
      
      // Determine order type based on user selection and user_type rules
      const hasParcelItems = orderItems.some(item => item.orderType === 'parcel');
      const hasDineInItems = orderItems.some(item => item.orderType === 'dine-in');
      
      console.log(`📋 Order analysis: User type: ${userData.user_type}, Parcel items: ${hasParcelItems}, Dine-in items: ${hasDineInItems}`);
      
      let finalIsParcel = isParcel || hasParcelItems;
      let parcelChargesApplied = false;
      let parcelChargePerItem = 0;
      
      // Special rule for user_type 3 after 5:30 PM - ALL orders become parcel automatically
      if (userData.user_type === 3 && isAfter530PM) {
        finalIsParcel = true;
        parcelChargesApplied = true;
        parcelChargePerItem = 5; // ₹5 per item for Girls Hosteller after 5:30 PM
        console.log('📦 AUTO-PARCEL: Girls Hosteller after 5:30 PM - all items become parcel with ₹5 charge');
      }
      // For user types 1,2 and user_type 3 before 5:30 PM - respect user choice
      else if (hasParcelItems && [1, 2, 3].includes(userData.user_type)) {
        parcelChargesApplied = true;
        parcelChargePerItem = 10; // ₹10 per item for manually selected parcel
        console.log(`📦 MANUAL-PARCEL: User type ${userData.user_type} selected parcel items - ₹${parcelChargePerItem} per parcel item`);
        
        // Special rate for user_type 3 before 5:30 PM when manually selected
        if (userData.user_type === 3 && !isAfter530PM) {
          parcelChargePerItem = 10; // Still ₹10 before 5:30 PM
          console.log('📦 Girls Hosteller before 5:30 PM - manual parcel selection: ₹10 per item');
        }
      } 
      // Pure dine-in orders (no parcel charges)
      else if (hasDineInItems && !hasParcelItems && !(userData.user_type === 3 && isAfter530PM)) {
        console.log('🍽️ DINE-IN: No parcel charges applied');
        finalIsParcel = false;
      } 
      // Mixed orders
      else if (hasParcelItems && hasDineInItems) {
        console.log('🔀 MIXED: Applying parcel charges only to parcel items');
        finalIsParcel = true;
      }
      
      // Apply parcel charges based on rules
      let finalOrderItems = orderItems.map(item => {
        // Auto-parcel for user_type 3 after 5:30 PM (all items become parcel)
        if (userData.user_type === 3 && isAfter530PM && parcelChargesApplied) {
          console.log(`💰 AUTO-PARCEL: Applying ₹${parcelChargePerItem} to: ${item.dish_id} (forced parcel)`);
          return {
            ...item,
            price: item.price + parcelChargePerItem,
            originalPrice: item.price,
            parcelChargeApplied: true,
            orderType: 'parcel' // Force to parcel type
          };
        }
        // Manual parcel selection for all user types
        else if (parcelChargesApplied && item.orderType === 'parcel') {
          console.log(`💰 MANUAL-PARCEL: Applying ₹${parcelChargePerItem} to: ${item.dish_id} (${item.orderType})`);
          return {
            ...item,
            price: item.price + parcelChargePerItem,
            originalPrice: item.price,
            parcelChargeApplied: true
          };
        } 
        // No parcel charges
        else {
          console.log(`🍽️ NO-CHARGE: ${item.dish_id} (${item.orderType || 'dine-in'})`);
          return {
            ...item,
            originalPrice: item.price,
            parcelChargeApplied: false
          };
        }
      });
      
      if (parcelChargesApplied) {
        const parcelItems = orderItems.filter(item => item.orderType === 'parcel');
        const totalParcelCharges = parcelItems.reduce((sum, item) => sum + (item.quantity * parcelChargePerItem), 0);
        console.log(`📦 Total parcel charges applied: ₹${totalParcelCharges} (${parcelItems.length} parcel items)`);
      }
      
      // Determine payment method for database
      let paymentMethod = 'COD'; // Default
      if (options.paymentMethod === 'Razorpay' || options.paymentMethod === 'UPI') {
        paymentMethod = 'Razorpay';
      } else if (options.paymentMethod === 'COD') {
        paymentMethod = 'COD';
      }
      
      console.log('💳 Payment method determined:', paymentMethod, 'from options:', options.paymentMethod);

      // Calculate total amount from final order items (with parcel charges applied)
      const calculatedTotal = finalOrderItems.reduce((sum, item) => {
        return sum + (item.price * item.quantity);
      }, 0);
      
      // Use provided total amount or calculated total
      const orderTotalAmount = options.totalAmount || calculatedTotal;
      
      console.log('💰 Total amount determined:', {
        providedTotal: options.totalAmount,
        calculatedTotal: calculatedTotal,
        finalTotal: orderTotalAmount
      });

      // Create order in database
      console.log('📝 Creating order in order_table...');
      const { data: order, error: orderError } = await supabase
        .from('order_table')
        .insert({
          user_id: userId,
          order_status: options.order_status || 'PENDING',
          delivery_required: deliveryRequired,
          is_parcel: finalIsParcel,
          COD: isCODOrder,
          payment_method: paymentMethod,
          payment_status: options.payment_status || 'pending',
          payment_verified: options.payment_verified || false,
          rz_transaction_id: options.rz_transaction_id || null,
          total_amount: orderTotalAmount,
          created_at: getDatabaseTimestamp()
        })
        .select()
        .single();

      if (orderError) {
        console.error('❌ Order creation failed:', orderError);
        return { data: null, error: orderError.message };
      }

      console.log('✅ Order created with ID:', order.order_id);

      // Add order items
      console.log('📝 Creating order items...');
      const orderItemsData = finalOrderItems.map(item => ({
        order_id: order.order_id,
        dish_id: item.dish_id,
        dish_category_id: item.dish_category_id,
        quantity: item.quantity,
        price: item.price, // This will include parcel charges if applied
        is_parcel: (item.orderType === 'parcel') || (userData.user_type === 3 && isAfter530PM) // Auto-parcel for user_type 3 after 5:30 PM
      }));

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(orderItemsData);

      if (itemsError) {
        console.error('❌ Order items creation failed:', itemsError);
        return { data: null, error: itemsError.message };
      }

      // Calculate total with parcel charges
      const totalAmount = finalOrderItems.reduce((sum, item) => {
        return sum + (item.price * item.quantity);
      }, 0);

      console.log('✅ Order items created successfully');
      console.log(`💰 Total Amount: ₹${totalAmount}`);
      console.log(`📦 Is Parcel: ${finalIsParcel}`);
      if (parcelChargesApplied) {
        console.log(`📦 Parcel charges automatically applied for Girls Hosteller after 5:30 PM`);
      }
      
      return { 
        data: { 
          ...order, 
          totalAmount: totalAmount,
          parcelChargesApplied: parcelChargesApplied
        }, 
        error: null 
      };
      
    } catch (error) {
      console.error('❌ Create order error:', error);
      return { data: null, error: error.message };
    }
  }

  // Update payment status
  static async updatePaymentStatus(orderId, status, transactionId = null, userType = null) {
    try {
      console.log('💳 Updating payment status:', { orderId, status, transactionId, userType });
      
      const updateData = {
        payment_status: status
      };
      
      // Set payment_verified to true for successful payments
      if (status === 'success') {
        updateData.payment_verified = true;
      }
      
      if (transactionId) {
        updateData.rz_transaction_id = transactionId;
      }
      
      const { error } = await supabase
        .from('order_table')
        .update(updateData)
        .eq('order_id', orderId);
      
      if (error) {
        console.error('❌ Payment status update failed:', error);
        return { success: false, error: error.message };
      }
      
      // For successful payments with transaction ID, also insert into payment_transactions
      if (status === 'success' && transactionId) {
        try {
          // First get order details to get amount and user_id
          const { data: orderData, error: orderError } = await supabase
            .from('order_table')
            .select('total_amount, user_id')
            .eq('order_id', orderId)
            .single();
          
          if (!orderError && orderData) {
            const { error: txnError } = await supabase
              .from('payment_transactions')
              .insert({
                transaction_id: transactionId,
                user_id: orderData.user_id,
                order_id: orderId,
                amount: orderData.total_amount,
                payment_method: 'Razorpay',
                status: 'completed',
                razorpay_payment_id: transactionId,
                created_at: getDatabaseTimestamp(),
                updated_at: getDatabaseTimestamp()
              });
            
            if (txnError) {
              console.warn('⚠️ Failed to insert payment transaction record:', txnError);
              // Don't fail the whole operation for this
            } else {
              console.log('✅ Payment transaction record created successfully');
            }
          }
        } catch (txnError) {
          console.warn('⚠️ Payment transaction insert failed:', txnError);
          // Don't fail the whole operation for this
        }
      }
      
      console.log('✅ Payment status updated successfully');
      return { success: true };
    } catch (error) {
      console.error('Update payment status error:', error);
      return { success: false, error: error.message };
    }
  }

  // Get user orders
  static async getUserOrders(userId) {
    try {
      const { data, error } = await supabase
        .from('order_table')
        .select(`
          *,
          order_items (
            *,
            dish:dishes (*)
          )
        `)
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return { data, error: null };
    } catch (error) {
      console.error('Get user orders error:', error);
      return { data: null, error: error.message };
    }
  }

  // Get failed orders (for admin visibility and debugging)
  static async getFailedOrders(limit = 50) {
    try {
      console.log('🔍 Fetching failed orders...');
      
      const { data, error } = await supabase
        .from('order_table')
        .select(`
          *,
          order_items (
            *,
            dish:dishes (name, price)
          ),
          user:users (username, email, user_type)
        `)
        .or('payment_status.eq.failed,payment_status.eq.failed_stock_released')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('❌ Get failed orders error:', error);
        return { data: null, error: error.message };
      }

      console.log(`✅ Found ${data?.length || 0} failed orders`);
      return { data, error: null };
    } catch (error) {
      console.error('Get failed orders error:', error);
      return { data: null, error: error.message };
    }
  }

  // Get user's failed orders
  static async getUserFailedOrders(userId) {
    try {
      console.log('🔍 Fetching failed orders for user:', userId);
      
      const { data, error } = await supabase
        .from('order_table')
        .select(`
          *,
          order_items (
            *,
            dish:dishes (name, price)
          )
        `)
        .eq('user_id', userId)
        .or('payment_status.eq.failed,payment_status.eq.failed_stock_released')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('❌ Get user failed orders error:', error);
        return { data: null, error: error.message };
      }

      console.log(`✅ Found ${data?.length || 0} failed orders for user`);
      return { data, error: null };
    } catch (error) {
      console.error('Get user failed orders error:', error);
      return { data: null, error: error.message };
    }
  }

  // Get all dishes with categories
  static async getDishes() {
    try {
      console.log('🍽️ Fetching dishes from database...');
      
      const { data, error } = await supabase
        .from('dishes')
        .select(`
          *,
          category:dishes_category(*)
        `)
        .order('name', { ascending: true });

      if (error) {
        console.error('❌ Get dishes error:', error);
        return { data: null, error: error.message };
      }

      console.log('✅ Dishes fetched successfully:', data?.length || 0);
      return { data, error: null };
    } catch (error) {
      console.error('Get dishes error:', error);
      return { data: null, error: error.message };
    }
  }

  // Get dishes by category
  static async getDishesByCategory(categoryId) {
    try {
      console.log('🍽️ Fetching dishes for category:', categoryId);
      
      const { data, error } = await supabase
        .from('dishes')
        .select(`
          *,
          category:dishes_category(*)
        `)
        .eq('dish_category_id', categoryId)
        .order('name', { ascending: true });

      if (error) {
        console.error('❌ Get dishes by category error:', error);
        return { data: null, error: error.message };
      }

      console.log('✅ Dishes fetched for category:', data?.length || 0);
      return { data, error: null };
    } catch (error) {
      console.error('Get dishes by category error:', error);
      return { data: null, error: error.message };
    }
  }

  // Get all dish categories
  static async getDishCategories() {
    try {
      console.log('📂 Fetching dish categories...');
      
      const { data, error } = await supabase
        .from('dishes_category')
        .select('*')
        .order('dish_category_name', { ascending: true });

      if (error) {
        console.error('❌ Get dish categories error:', error);
        return { data: null, error: error.message };
      }

      console.log('✅ Dish categories fetched:', data?.length || 0);
      return { data, error: null };
    } catch (error) {
      console.error('Get dish categories error:', error);
      return { data: null, error: error.message };
    }
  }

  // Atomic order creation with stock reservation (prevents race conditions)
  static async createOrderWithStockReservation(userId, orderItems, isParcel = false, deliveryRequired = false, options = {}) {
    try {
      console.log('🔐 Starting atomic order creation with stock reservation');
      console.log('📋 Order details:', { userId, itemCount: orderItems.length, isParcel, deliveryRequired, options });

      // Step 1: Use database function for atomic stock check and reservation
      const reservationResult = await this.reserveStock(orderItems);
      if (!reservationResult.success) {
        console.error('❌ Stock reservation failed:', reservationResult.error);
        return { success: false, error: reservationResult.error, requiresRefresh: true };
      }

      console.log('✅ Stock reserved successfully');

      // Step 2: Create the order (if this fails, we'll release the reservation)
      try {
        const orderResult = await this.createOrder(userId, orderItems, isParcel, deliveryRequired, options);
        
        // Check if order creation was successful (has data and no error)
        if (orderResult.data && !orderResult.error) {
          console.log('✅ Order created successfully with reserved stock');
          return { success: true, data: orderResult.data, error: null };
        } else {
          // Order creation failed - release the reservation
          console.error('❌ Order creation failed, releasing stock reservation');
          await this.releaseStockReservation(orderItems);
          return { success: false, error: orderResult.error || 'Order creation failed' };
        }
      } catch (orderError) {
        // Order creation failed - release the reservation
        console.error('❌ Order creation error, releasing stock reservation:', orderError);
        await this.releaseStockReservation(orderItems);
        return { success: false, error: orderError.message || 'Order creation failed' };
      }

    } catch (error) {
      console.error('❌ Atomic order creation error:', error);
      return { success: false, error: error.message };
    }
  }

  // Reserve stock atomically using database-level operations
  static async reserveStock(orderItems) {
    try {
      console.log('🔒 Reserving stock for', orderItems.length, 'items...');

      // Process each item with atomic operations
      for (const item of orderItems) {
        console.log(`🔍 Reserving stock for dish ${item.dish_id}, quantity: ${item.quantity}`);

        // Atomic stock check and update in a single operation
        const result = await this.atomicStockUpdate(item.dish_id, item.quantity);
        if (!result.success) {
          return result;
        }

        console.log(`✅ Stock reserved for dish ${item.dish_id}`);
      }

      console.log('✅ All stock reservations successful');
      return { success: true };
    } catch (error) {
      console.error('❌ Stock reservation error:', error);
      return { success: false, error: error.message };
    }
  }

  // Atomic stock update using optimistic concurrency with retry logic
  static async atomicStockUpdate(dishId, quantityNeeded, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        console.log(`🔄 Attempt ${attempt}/${maxRetries} for dish ${dishId}`);

        // Get current stock
        const { data: currentDish, error: fetchError } = await supabase
          .from('dishes')
          .select('dish_id, name, quantity')
          .eq('dish_id', dishId)
          .single();

        if (fetchError || !currentDish) {
          return { success: false, error: `Failed to fetch dish ${dishId}` };
        }

        const currentStock = currentDish.quantity || 0;
        
        // Check stock availability
        if (currentStock < quantityNeeded) {
          return { 
            success: false, 
            error: `Insufficient stock for ${currentDish.name}. Available: ${currentStock}, Required: ${quantityNeeded}`,
            availableStock: currentStock
          };
        }

        // Atomic update with concurrency check
        const newQuantity = currentStock - quantityNeeded;
        const { data: updateData, error: updateError } = await supabase
          .from('dishes')
          .update({ quantity: newQuantity })
          .eq('dish_id', dishId)
          .eq('quantity', currentStock) // Critical: This prevents race conditions
          .select('dish_id, quantity, name');

        if (updateError) {
          if (attempt < maxRetries) {
            console.warn(`⚠️ Update failed for dish ${dishId}, retrying...`);
            await new Promise(resolve => setTimeout(resolve, 100 * attempt)); // Exponential backoff
            continue;
          }
          return { success: false, error: `Update failed for ${currentDish.name}: ${updateError.message}` };
        }

        if (!updateData || updateData.length === 0) {
          // Concurrent update detected - another order modified the stock
          if (attempt < maxRetries) {
            console.warn(`⚠️ Concurrent update detected for dish ${dishId}, retrying...`);
            await new Promise(resolve => setTimeout(resolve, 50 * attempt)); // Short retry delay
            continue;
          }
          return { 
            success: false, 
            error: `Stock changed for ${currentDish.name} during processing. Another order was placed simultaneously.` 
          };
        }

        console.log(`✅ Atomic update successful for ${currentDish.name}: ${currentStock} → ${newQuantity}`);
        return { success: true, updatedDish: updateData[0] };

      } catch (error) {
        if (attempt < maxRetries) {
          console.warn(`⚠️ Error during attempt ${attempt} for dish ${dishId}:`, error);
          await new Promise(resolve => setTimeout(resolve, 100 * attempt));
          continue;
        }
        return { success: false, error: error.message };
      }
    }

    return { success: false, error: `Max retries (${maxRetries}) exceeded for dish ${dishId}` };
  }

  // Release stock reservation (in case order creation fails)
  static async releaseStockReservation(orderItems) {
    try {
      console.log('🔓 Releasing stock reservations...');
      
      for (const item of orderItems) {
        // Get current stock and add back the reserved quantity
        const { data: currentDish, error: fetchError } = await supabase
          .from('dishes')
          .select('dish_id, name, quantity')
          .eq('dish_id', item.dish_id)
          .single();

        if (fetchError || !currentDish) {
          console.warn(`⚠️ Failed to fetch dish ${item.dish_id} for reservation release`);
          continue;
        }

        const restoredQuantity = currentDish.quantity + item.quantity;
        const { error: releaseError } = await supabase
          .from('dishes')
          .update({ quantity: restoredQuantity })
          .eq('dish_id', item.dish_id);

        if (releaseError) {
          console.warn(`⚠️ Failed to release reservation for dish ${item.dish_id}:`, releaseError);
        } else {
          console.log(`✅ Released reservation for ${currentDish.name}: ${currentDish.quantity} → ${restoredQuantity}`);
        }
      }
    } catch (error) {
      console.error('❌ Error releasing stock reservations:', error);
    }
  }

  // Release stock for a failed order by order ID (restores stock when payment fails)
  static async releaseStockForFailedOrder(orderId) {
    try {
      console.log('🔓 Releasing stock for failed order:', orderId);
      return await this.releaseStockForFailedOrderFallback(orderId);
    } catch (error) {
      console.error('❌ Error releasing stock for failed order:', error);
      return { success: false, error: error.message };
    }
  }

  // Fallback method for stock release with enhanced duplicate prevention
  static async releaseStockForFailedOrderFallback(orderId) {
    try {
      console.log('🔄 Using fallback stock release method for order:', orderId);
      
      // Step 1: First check current order status to understand the state
      const { data: currentOrder, error: checkError } = await supabase
        .from('order_table')
        .select('order_id, payment_status, order_status')
        .eq('order_id', orderId)
        .single();

      if (checkError) {
        console.error('❌ Failed to check order status:', checkError);
        return { success: false, error: checkError.message };
      }

      console.log('📋 Current order status:', currentOrder);

      if (currentOrder.payment_status === 'failed_stock_released') {
        console.log('ℹ️ Stock already released for order:', orderId);
        return { success: true, message: 'Stock was already released for this order' };
      }

      // Step 2: Update order status to prevent duplicate processing
      const { data: statusUpdateResult, error: statusUpdateError } = await supabase
        .from('order_table')
        .update({ 
          payment_status: 'failed_stock_released'
        })
        .eq('order_id', orderId)
        .neq('payment_status', 'failed_stock_released') // Only update if not already released
        .select('payment_status');

      if (statusUpdateError) {
        console.error('❌ Failed to update order status:', statusUpdateError);
        return { success: false, error: statusUpdateError.message };
      }

      if (!statusUpdateResult || statusUpdateResult.length === 0) {
        console.log('ℹ️ Stock already released for order:', orderId);
        return { success: true, message: 'Stock was already released for this order' };
      }

      console.log('✅ Order status updated to failed_stock_released');
      
      // Step 2: Get order items for stock restoration
      const { data: orderItems, error: fetchError } = await supabase
        .from('order_items')
        .select('dish_id, quantity, dish:dishes(name)')
        .eq('order_id', orderId);

      if (fetchError) {
        console.error('❌ Failed to fetch order items for stock release:', fetchError);
        return { success: false, error: fetchError.message };
      }

      if (!orderItems || orderItems.length === 0) {
        console.warn('⚠️ No order items found for order:', orderId);
        return { success: true, message: 'No items to release stock for' };
      }

      console.log(`📦 Found ${orderItems.length} items to release stock for`);
      console.log('📋 Order items details:', orderItems.map(item => ({
        dish_id: item.dish_id,
        quantity: item.quantity,
        dish_name: item.dish?.name
      })));

      // Step 3: Release stock for each item with atomic updates and retry logic
      const restorationResults = [];
      for (const item of orderItems) {
        try {
          console.log(`🔄 Restoring stock for dish ${item.dish_id}, quantity: ${item.quantity}`);

          // Retry logic for atomic stock restoration
          let restored = false;
          for (let attempt = 1; attempt <= 3; attempt++) {
            try {
              // Get current stock
              const { data: currentDish, error: fetchError } = await supabase
                .from('dishes')
                .select('dish_id, name, quantity')
                .eq('dish_id', item.dish_id)
                .single();

              if (fetchError || !currentDish) {
                console.warn(`⚠️ Failed to fetch dish ${item.dish_id} for stock release:`, fetchError);
                restorationResults.push({ dish_id: item.dish_id, success: false, error: fetchError?.message || 'Dish not found' });
                break;
              }

              // Atomic stock restoration with current quantity check
              const restoredQuantity = currentDish.quantity + item.quantity;
              const { data: updateResult, error: updateError } = await supabase
                .from('dishes')
                .update({ quantity: restoredQuantity })
                .eq('dish_id', item.dish_id)
                .eq('quantity', currentDish.quantity) // Atomic: only update if quantity hasn't changed
                .select('dish_id, name, quantity');

              if (updateError) {
                console.warn(`⚠️ Attempt ${attempt}/3 failed to restore stock for dish ${item.dish_id}:`, updateError);
                if (attempt === 3) {
                  restorationResults.push({ dish_id: item.dish_id, success: false, error: updateError.message });
                }
                continue;
              }

              if (updateResult && updateResult.length > 0) {
                const updatedDish = updateResult[0];
                console.log(`✅ Stock restored for ${updatedDish.name}: ${currentDish.quantity} + ${item.quantity} = ${updatedDish.quantity}`);
                restorationResults.push({ 
                  dish_id: item.dish_id, 
                  success: true, 
                  name: updatedDish.name,
                  previous_quantity: currentDish.quantity,
                  restored_quantity: item.quantity,
                  new_total: updatedDish.quantity
                });
                restored = true;
                break;
              } else {
                // Concurrent update detected, retry
                console.warn(`⚠️ Concurrent update detected for dish ${item.dish_id}, retrying...`);
                if (attempt < 3) {
                  await new Promise(resolve => setTimeout(resolve, 100 * attempt));
                }
              }
            } catch (attemptError) {
              console.warn(`⚠️ Attempt ${attempt}/3 error for dish ${item.dish_id}:`, attemptError);
              if (attempt === 3) {
                restorationResults.push({ dish_id: item.dish_id, success: false, error: attemptError.message });
              }
            }
          }
        } catch (itemError) {
          console.warn(`⚠️ Error processing item ${item.dish_id}:`, itemError);
          restorationResults.push({ dish_id: item.dish_id, success: false, error: itemError.message });
        }
      }

      const successfulRestorations = restorationResults.filter(r => r.success);
      const failedRestorations = restorationResults.filter(r => !r.success);

      console.log(`✅ Stock restoration completed: ${successfulRestorations.length} successful, ${failedRestorations.length} failed`);
      
      if (failedRestorations.length > 0) {
        console.warn('⚠️ Some stock restorations failed:', failedRestorations);
      }

      return { 
        success: true, 
        message: `Stock successfully restored for failed order. Restored ${successfulRestorations.length} items.`,
        details: restorationResults
      };

    } catch (error) {
      console.error('❌ Error in fallback stock release method:', error);
      return { success: false, error: error.message };
    }
  }

  // Reduce dish quantities with atomic stock validation (used for quantity management)
  static async reduceDishQuantities(orderItems) {
    try {
      console.log('🔄 Starting atomic quantity reduction for items:', orderItems.length);
      
      // Phase 1: Validate all items have sufficient stock BEFORE reducing any
      console.log('🔍 Phase 1: Validating stock for all items...');
      const stockValidations = [];
      
      for (const item of orderItems) {
        console.log(`\n🔍 Validating stock for dish ${item.dish_id}, required: ${item.quantity}`);
        
        // Get current dish data with row-level locking to prevent race conditions
        const { data: currentDish, error: fetchError } = await supabase
          .from('dishes')
          .select('dish_id, name, quantity')
          .eq('dish_id', item.dish_id)
          .single();

        if (fetchError) {
          console.error(`❌ Failed to fetch dish ${item.dish_id}:`, fetchError);
          if (fetchError.code === 'PGRST116') {
            return { success: false, error: `Dish ${item.dish_id} not found` };
          }
          return { success: false, error: `Failed to fetch dish ${item.dish_id}: ${fetchError.message}` };
        }

        if (!currentDish) {
          return { success: false, error: `No data for dish ${item.dish_id}` };
        }

        const currentQuantity = currentDish.quantity || 0;
        console.log(`📊 Dish: ${currentDish.name} - Current stock: ${currentQuantity}, Required: ${item.quantity}`);

        // Validate stock availability
        if (currentQuantity < item.quantity) {
          const errorMsg = `Insufficient stock for ${currentDish.name}. Available: ${currentQuantity}, Required: ${item.quantity}`;
          console.error(`❌ ${errorMsg}`);
          return { success: false, error: errorMsg, insufficientItems: [{ name: currentDish.name, available: currentQuantity, required: item.quantity }] };
        }

        stockValidations.push({
          dish_id: item.dish_id,
          name: currentDish.name,
          currentQuantity,
          requiredQuantity: item.quantity,
          newQuantity: currentQuantity - item.quantity
        });
      }

      console.log('✅ Phase 1 Complete: All items have sufficient stock');

      // Phase 2: Atomically update all quantities
      console.log('� Phase 2: Atomically updating quantities...');
      const updatePromises = stockValidations.map(async (validation) => {
        console.log(`📝 Updating ${validation.name}: ${validation.currentQuantity} → ${validation.newQuantity}`);
        
        // Perform atomic update with optimistic concurrency control
        const { data: updateData, error: updateError } = await supabase
          .from('dishes')
          .update({ quantity: validation.newQuantity })
          .eq('dish_id', validation.dish_id)
          .eq('quantity', validation.currentQuantity) // Ensure quantity hasn't changed since validation
          .select('dish_id, quantity, name');

        if (updateError) {
          console.error(`❌ Failed to update dish ${validation.dish_id}:`, updateError);
          throw new Error(`Failed to update ${validation.name}: ${updateError.message}`);
        }

        if (!updateData || updateData.length === 0) {
          // Quantity changed between validation and update - another order processed
          console.error(`❌ Concurrent update detected for ${validation.name}`);
          throw new Error(`Stock changed for ${validation.name} during processing. Please retry your order.`);
        }

        console.log(`✅ Successfully updated ${validation.name}: ${validation.currentQuantity} → ${updateData[0].quantity}`);
        return updateData[0];
      });

      // Execute all updates
      try {
        const updateResults = await Promise.all(updatePromises);
        console.log('✅ Phase 2 Complete: All quantities updated successfully');
        console.log('🎯 Final stock levels:', updateResults.map(r => `${r.name}: ${r.quantity}`).join(', '));
        return { success: true, updatedItems: updateResults };
      } catch (updateError) {
        console.error('❌ Atomic update failed:', updateError);
        
        // If any update fails, we need to rollback (but Supabase transactions would handle this better)
        console.warn('⚠️ Some updates may have succeeded - manual rollback may be needed');
        return { success: false, error: updateError.message, requiresRollback: true };
      }

    } catch (error) {
      console.error('❌ Reduce dish quantities error:', error);
      return { success: false, error: error.message };
    }
  }

  // Smart quantity reduction based on user type and payment method
  static async reduceQuantitiesIfEligible(orderId, orderItems, userType, paymentMethod, paymentStatus) {
    try {
      console.log('🧠 Smart quantity reduction check:', {
        orderId,
        userType,
        paymentMethod,
        paymentStatus,
        itemsCount: orderItems.length,
        itemDetails: orderItems.map(item => ({ dish_id: item.dish_id, quantity: item.quantity }))
      });

      // Get current IST time for Girls Hosteller COD check - Fixed timezone calculation
      const now = new Date();
      const utcTime = now.getTime() + (now.getTimezoneOffset() * 60000);
      const istOffset = 5.5; // IST is UTC+5:30
      const istTime = new Date(utcTime + (istOffset * 3600000));
      
      const currentHour = istTime.getHours();
      const currentMinute = istTime.getMinutes();
      const isAfter530PM = currentHour > 17 || (currentHour === 17 && currentMinute >= 30);

      console.log('🕐 IST Time Check for quantity reduction:', {
        currentIST: istTime.toString(),
        currentHour,
        currentMinute,
        isAfter530PM,
        timeString: `${currentHour}:${currentMinute.toString().padStart(2, '0')}`
      });

      let shouldReduceQuantity = false;
      let reason = '';

      // Business Logic for Quantity Reduction:
      if (userType === 1 || userType === 2) {
        // Day Scholar (1) or Boys Hosteller (2): Only reduce on successful payment
        if (paymentStatus === 'success') {
          shouldReduceQuantity = true;
          reason = `${userType === 1 ? 'Day Scholar' : 'Boys Hosteller'} - Online payment successful`;
        } else {
          reason = `${userType === 1 ? 'Day Scholar' : 'Boys Hosteller'} - Waiting for payment success`;
        }
      } else if (userType === 3) {
        // Girls Hosteller (3): More complex logic
        if (paymentMethod === 'COD' && isAfter530PM) {
          // COD after 5:30 PM - reduce immediately (even if status is pending)
          shouldReduceQuantity = true;
          reason = 'Girls Hosteller - COD after 5:30 PM (immediate reduction)';
        } else if (paymentMethod === 'Razorpay' || !isAfter530PM) {
          // Razorpay payment OR before 5:30 PM - reduce only on success
          if (paymentStatus === 'success') {
            shouldReduceQuantity = true;
            reason = `Girls Hosteller - ${paymentMethod === 'Razorpay' ? 'Razorpay' : 'Before 5:30 PM'} payment successful`;
          } else {
            reason = `Girls Hosteller - ${paymentMethod === 'Razorpay' ? 'Razorpay' : 'Before 5:30 PM'} waiting for payment success`;
          }
        }
      } else {
        reason = 'Unknown user type - no reduction';
      }

      console.log(`📊 Quantity reduction decision: ${shouldReduceQuantity ? '✅ REDUCE' : '🚫 SKIP'} - ${reason}`);

      if (shouldReduceQuantity) {
        // Proceed with quantity reduction
        console.log('🔄 Attempting quantity reduction...');
        const result = await this.reduceDishQuantities(orderItems);
        
        console.log('📋 Quantity reduction raw result:', result);
        
        // If quantity reduction fails due to permissions or other issues, 
        // we'll still consider the order successful but log the issue
        if (!result.success) {
          console.warn('⚠️ Quantity reduction failed, but order will proceed:', result.error);
          return { 
            success: true, 
            quantityReductionFailed: true, 
            quantityError: result.error,
            message: 'Order successful, but quantity reduction failed'
          };
        }
        
        return result;
      } else {
        // Skip quantity reduction for now
        console.log('⏳ Quantity reduction skipped - will be handled later when payment succeeds');
        return { success: true, skipped: true, reason };
      }

    } catch (error) {
      console.error('Smart quantity reduction error:', error);
      return { success: false, error: error.message };
    }
  }
}
