import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { getDatabaseTimestamp } from '../utils/timezoneUtils';
import { Config } from './appConfig';

// Use the centralized config
const SUPABASE_URL = Config.SUPABASE_URL;
const SUPABASE_ANON_KEY = Config.SUPABASE_ANON_KEY;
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

export default supabase;

/**
 * Helper class for database operations with billing software schema
 */
export class BillingDBHelper {
  // Password hashing utility
  static async hashPassword(password) {
    return await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      password,
      { encoding: Crypto.CryptoEncoding.HEX }
    );
  }

  // Create new user account
  static async createUser(username, password, role = 'customer') {
    try {
      console.log('🔐 CreateUser called with:', { username, role, password: password ? 'PROVIDED' : 'NOT PROVIDED' });
      
      // Validate input parameters
      if (!username || !password) {
        return { error: 'Username and password are required', data: null };
      }

      // Clean username
      username = String(username).trim().toLowerCase();
      
      // Validate username format (alphanumeric + underscore, 3-20 chars)
      const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
      if (!usernameRegex.test(username)) {
        return { error: 'Username must be 3-20 characters and contain only letters, numbers, and underscores', data: null };
      }

      // Check if username already exists
      const { data: existingUser, error: checkError } = await supabase
        .from('user_table')
        .select('username')
        .eq('username', username)
        .single();

      if (existingUser) {
        return { error: 'Username already exists. Please choose a different username.', data: null };
      }

      // Hash password
      const hashedPassword = await this.hashPassword(password);
      console.log('🔐 Password hashed successfully');

      // Create new user
      const { data: newUser, error: insertError } = await supabase
        .from('user_table')
        .insert([
          {
            username,
            password_hash: hashedPassword,
            role,
            created_at: getDatabaseTimestamp()
          }
        ])
        .select()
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
            role: newUser.role,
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
      const loginField = String(usernameOrEmail).trim().toLowerCase();
      
      // Hash the provided password
      const hashedPassword = await this.hashPassword(password);
      console.log('🔐 Password hashed for comparison');

      // Query user by username (assuming username is used for login)
      const { data: user, error: queryError } = await supabase
        .from('user_table')
        .select('*')
        .eq('username', loginField)
        .eq('password_hash', hashedPassword)
        .single();

      if (queryError || !user) {
        console.error('❌ Login failed:', queryError?.message || 'Invalid credentials');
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
            role: user.role,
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
        .select('user_id, username, role, created_at')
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
            role: dbUser.role,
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
      return { data: null, error: null };
    } catch (error) {
      console.error('Sign out error:', error);
      return { data: null, error: error.message };
    }
  }

  // Get dishes
  static async getDishes() {
    try {
      const { data, error } = await supabase
        .from('dishes')
        .select(`
          *,
          dish_categories (
            dish_category_id,
            dish_category_name
          )
        `)
        .eq('is_available', true)
        .order('dish_id');

      if (error) throw error;

      // Transform data to match expected format
      const transformedData = data.map(dish => ({
        ...dish,
        category: dish.dish_categories
      }));

      return { data: transformedData, error: null };
    } catch (error) {
      console.error('Get dishes error:', error);
      return { data: null, error: error.message };
    }
  }

  // Get dish categories
  static async getDishCategories() {
    try {
      const { data, error } = await supabase
        .from('dish_categories')
        .select('*')
        .order('dish_category_id');

      if (error) throw error;
      return { data, error: null };
    } catch (error) {
      console.error('Get dish categories error:', error);
      return { data: null, error: error.message };
    }
  }

  // Create order
  static async createOrder(userId, orderItems, isParcel = false, deliveryRequired = false) {
    try {
      // Create order with proper timestamp
      const { data: order, error: orderError } = await supabase
        .from('order_table')
        .insert({
          user_id: userId,
          order_status: 'PENDING',
          delivery_required: deliveryRequired,
          is_parcel: isParcel,
          COD: true,
          created_at: getDatabaseTimestamp()
        })
        .select()
        .single();

      if (orderError) throw orderError;

      // Add order items
      const orderItemsData = orderItems.map(item => ({
        order_id: order.order_id,
        dish_id: item.dish_id,
        dish_category_id: item.dish_category_id, // Store category ID
        quantity: item.quantity,
        price: item.price
      }));

      console.log('📝 Creating order items with category IDs:', orderItemsData);

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(orderItemsData);

      if (itemsError) throw itemsError;

      return { data: order, error: null };
    } catch (error) {
      console.error('Create order error:', error);
      return { data: null, error: error.message };
    }
  }

  // Reduce dish quantities after successful payment
  static async reduceDishQuantities(orderItems) {
    try {
      console.log('🔻 Reducing dish quantities for order items:', orderItems);
      
      const updatePromises = orderItems.map(async (item) => {
        const dishId = item.dish_id;
        const quantityToReduce = item.quantity;
        
        // Get current dish quantity
        const { data: dish, error: fetchError } = await supabase
          .from('dishes')
          .select('quantity, name')
          .eq('dish_id', dishId)
          .single();
        
        if (fetchError) {
          console.error(`Error fetching dish ${dishId}:`, fetchError);
          return { success: false, dishId, error: fetchError.message };
        }
        
        const currentQuantity = dish.quantity || 0;
        const newQuantity = Math.max(0, currentQuantity - quantityToReduce);
        
        console.log(`📊 ${dish.name}: ${currentQuantity} → ${newQuantity} (reduced by ${quantityToReduce})`);
        
        // Update dish quantity
        const { error: updateError } = await supabase
          .from('dishes')
          .update({ quantity: newQuantity })
          .eq('dish_id', dishId);
        
        if (updateError) {
          console.error(`Error updating dish ${dishId}:`, updateError);
          return { success: false, dishId, error: updateError.message };
        }
        
        return { success: true, dishId, oldQuantity: currentQuantity, newQuantity };
      });
      
      const results = await Promise.all(updatePromises);
      const failures = results.filter(result => !result.success);
      
      if (failures.length > 0) {
        console.error('❌ Some dish quantity updates failed:', failures);
        return { success: false, errors: failures };
      }
      
      console.log('✅ All dish quantities updated successfully');
      return { success: true, results };
      
    } catch (error) {
      console.error('Reduce dish quantities error:', error);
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
          order_items(
            *,
            dish:dishes(*)
          ),
          bills:bill_table(*)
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

  /**
   * Update payment status and transaction ID for an order
   * @param {number} orderId - Order ID
   * @param {string} paymentStatus - 'success', 'failed', 'pending', 'cod'
   * @param {string} transactionId - Razorpay transaction ID (only for online payments)
   * @param {number} userType - User type (1=Day Scholar, 2=Boys Hosteller, 3=Girls Hosteller)
   */
  static async updatePaymentStatus(orderId, paymentStatus, transactionId = null, userType = null) {
    try {
      console.log('📝 Updating payment status:', { orderId, paymentStatus, transactionId, userType });
      
      const updateData = {};

      // Handle different payment scenarios
      if (paymentStatus === 'success' && transactionId) {
        // Online payment success - store transaction ID and mark as success
        updateData.payment_status = 'success';
        updateData.rz_transaction_id = transactionId;
      } else if (paymentStatus === 'cod') {
        // COD payment - check if it's girls hosteller
        if (userType === 3) {
          // Girls hosteller COD - mark as pending for collection after 5:30 PM
          updateData.payment_status = 'pending';
          updateData.rz_transaction_id = null;
        } else {
          // Regular COD - mark as pending, pay on delivery
          updateData.payment_status = 'pending';
          updateData.rz_transaction_id = null;
        }
      } else if (paymentStatus === 'failed') {
        // Payment failed
        updateData.payment_status = 'failed';
        updateData.rz_transaction_id = null;
      } else if (paymentStatus === 'pending') {
        // Payment pending
        updateData.payment_status = 'pending';
        if (!transactionId) {
          updateData.rz_transaction_id = null;
        }
      } else {
        // Default case - just update the status
        updateData.payment_status = paymentStatus;
        if (transactionId) {
          updateData.rz_transaction_id = transactionId;
        }
      }

      console.log('📝 Final update data:', updateData);

      const { data, error } = await supabase
        .from('order_table')
        .update(updateData)
        .eq('order_id', orderId)
        .select();

      if (error) {
        console.error('❌ Error updating payment status:', error);
        throw error;
      }

      console.log('✅ Payment status updated successfully:', data);
      return { success: true, data };
    } catch (error) {
      console.error('💥 updatePaymentStatus failed:', error);
      return { success: false, error: error.message };
    }
  }

  // Alias for backward compatibility
  static async updateDishQuantities(orderItems) {
    return await this.reduceDishQuantities(orderItems);
  }
}
