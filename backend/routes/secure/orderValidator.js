// Secure Order Validation Service for RestaurantAppClean
const { createClient } = require('@supabase/supabase-js');

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Server-side order validation service
 * Prevents client-side tampering of prices, stock, and order data
 */
class SecureOrderValidator {
  
  /**
   * Validate and sanitize order items with server-side pricing
   */
  static async validateOrderItems(orderItems, userId) {
    try {
      console.log(`🔍 Validating ${orderItems.length} order items for user ${userId}`);
      
      if (!Array.isArray(orderItems) || orderItems.length === 0) {
        throw new Error('Invalid order items: must be non-empty array');
      }

      const validatedItems = [];
      let serverCalculatedTotal = 0;

      for (const item of orderItems) {
        // Validate required fields
        if (!item.dish_id || !item.quantity || item.quantity <= 0) {
          throw new Error(`Invalid item data: ${JSON.stringify(item)}`);
        }

        // Get current dish data from database (NEVER trust client prices)
        const { data: dish, error: dishError } = await supabase
          .from('dishes')
          .select(`
            dish_id,
            name,
            price,
            quantity,
            dish_category_id,
            category:dish_categories(
              category_id,
              category_name
            )
          `)
          .eq('dish_id', item.dish_id)
          .single();

        if (dishError || !dish) {
          throw new Error(`Dish not found: ${item.dish_id}`);
        }

        // Check if dish is available (price > 0 means active)
        if (!dish.price || dish.price <= 0) {
          throw new Error(`Dish '${dish.name}' is currently unavailable`);
        }

        // Server-side stock validation (atomic check)
        if (dish.quantity < item.quantity) {
          throw new Error(`Insufficient stock for '${dish.name}'. Available: ${dish.quantity}, Requested: ${item.quantity}`);
        }

        // Calculate server-side pricing (prevents price manipulation)
        const itemTotal = parseFloat(dish.price) * parseInt(item.quantity);
        serverCalculatedTotal += itemTotal;

        // Validate dish category exists
        if (!dish.category || !dish.category.category_id) {
          throw new Error(`Invalid category for dish '${dish.name}'`);
        }

        validatedItems.push({
          dish_id: dish.dish_id,
          dish_name: dish.name,
          dish_category_id: dish.category.category_id,
          quantity: parseInt(item.quantity),
          price: parseFloat(dish.price), // Server-determined price
          total: itemTotal,
          original_stock: dish.quantity
        });
      }

      console.log(`✅ Validated ${validatedItems.length} items, total: ₹${serverCalculatedTotal}`);
      
      return {
        validatedItems,
        serverCalculatedTotal: Math.round(serverCalculatedTotal * 100) / 100 // Round to 2 decimal places
      };
    } catch (error) {
      console.error('Order validation error:', error);
      throw error;
    }
  }

  /**
   * Validate payment amount against server-calculated total
   */
  static validatePaymentAmount(clientTotal, serverTotal, tolerance = 0.01) {
    const difference = Math.abs(clientTotal - serverTotal);
    
    if (difference > tolerance) {
      throw new Error(
        `Price mismatch detected. Client: ₹${clientTotal}, Server: ₹${serverTotal}, Difference: ₹${difference}`
      );
    }
    
    return true;
  }

  /**
   * Validate user permissions for order creation
   */
  static async validateUserPermissions(user, orderData) {
    try {
      // Check if user can place orders
      if (!user.is_active) {
        throw new Error('Account is deactivated');
      }

      // Special validation for student users
      if (user.role === 'student') {
        const { payment_method, payment_verified, payment_id } = orderData;
        
        // Students can use COD without payment verification
        if (payment_method === 'COD' || payment_method === 'cod') {
          console.log(`✅ COD order approved for student: ${user.username}`);
          return true;
        }

        // For non-COD payments, students must have verified payment
        if (!payment_verified || !payment_id) {
          throw new Error('Students must complete payment verification before placing non-COD orders');
        }

        // Additional payment verification for students
        const isPaymentValid = await this.verifyStudentPayment(payment_id, user.user_id);
        if (!isPaymentValid) {
          throw new Error('Payment verification failed for student order');
        }
      }

      return true;
    } catch (error) {
      console.error('User permission validation error:', error);
      throw error;
    }
  }

  /**
   * Verify student payment status
   */
  static async verifyStudentPayment(paymentId, userId) {
    try {
      if (!paymentId) return false;

      const { data: payment, error } = await supabase
        .from('payment_transactions')
        .select('*')
        .eq('transaction_id', paymentId)
        .eq('user_id', userId)
        .eq('status', 'completed')
        .single();

      return !error && payment;
    } catch (error) {
      console.error('Payment verification error:', error);
      return false;
    }
  }

  /**
   * Atomic stock reservation with rollback capability
   */
  static async reserveStock(validatedItems) {
    const reservations = [];
    
    try {
      // Start a transaction for atomic stock updates
      for (const item of validatedItems) {
        const { data: updatedDish, error } = await supabase
          .from('dishes')
          .update({
            quantity: item.original_stock - item.quantity,
            updated_at: new Date()
          })
          .eq('dish_id', item.dish_id)
          .eq('quantity', item.original_stock) // Prevent race conditions
          .select()
          .single();

        if (error || !updatedDish) {
          // Rollback previous reservations
          await this.rollbackStockReservations(reservations);
          throw new Error(`Failed to reserve stock for dish ${item.dish_id}: ${error?.message || 'Stock changed during transaction'}`);
        }

        reservations.push({
          dish_id: item.dish_id,
          reserved_quantity: item.quantity,
          old_stock: item.original_stock,
          new_stock: updatedDish.quantity
        });
      }

      console.log(`✅ Stock reserved for ${reservations.length} items`);
      return reservations;
    } catch (error) {
      console.error('Stock reservation error:', error);
      throw error;
    }
  }

  /**
   * Rollback stock reservations in case of failure
   */
  static async rollbackStockReservations(reservations) {
    console.log(`🔄 Rolling back ${reservations.length} stock reservations`);
    
    for (const reservation of reservations) {
      try {
        await supabase
          .from('dishes')
          .update({
            quantity: reservation.old_stock,
            updated_at: new Date()
          })
          .eq('dish_id', reservation.dish_id);
      } catch (rollbackError) {
        console.error(`Failed to rollback stock for dish ${reservation.dish_id}:`, rollbackError);
      }
    }
  }

  /**
   * Create secure order with full validation
   */
  static async createSecureOrder(userId, orderItems, orderOptions) {
    try {
      console.log(`🏗️ Creating secure order for user ${userId}`);
      
      const { payment_method, payment_verified, payment_id, estimated_time } = orderOptions;

      // 1. Validate and calculate server-side pricing
      const { validatedItems, serverCalculatedTotal } = await this.validateOrderItems(orderItems, userId);

      // 2. Get user data for permission validation
      const { data: user, error: userError } = await supabase
        .from('user_table')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (userError || !user) {
        throw new Error('User not found');
      }

      // 3. Validate user permissions and payment status
      await this.validateUserPermissions(user, {
        payment_method,
        payment_verified,
        payment_id
      });

      // 4. Atomically reserve stock
      const stockReservations = await this.reserveStock(validatedItems);

      // Create order record using your existing order_table structure
      const { data: order, error: orderError } = await supabase
        .from('order_table') // Using your existing table name
        .insert({
          user_id: userId,
          total_amount: serverCalculatedTotal,
          estimated_time: estimated_time || 15,
          payment_method: payment_method || 'COD',
          payment_status: payment_method === 'COD' ? 'pending' : (payment_verified ? 'completed' : 'processing'),
          rz_transaction_id: payment_id || null, // Using your existing column
          payment_verified: payment_verified || false,
          order_status: 'PENDING', // Using your default status
          is_parcel: orderOptions.is_parcel || false,
          delivery_required: orderOptions.delivery_required || false,
          COD: payment_method === 'COD' ? true : false, // Your existing COD column
          created_at: new Date(),
          updated_at: new Date()
        })
        .select()
        .single();

      if (orderError || !order) {
        // Rollback stock reservations
        await this.rollbackStockReservations(stockReservations);
        throw new Error(`Failed to create order: ${orderError?.message}`);
      }

      // 6. Create order items (using your existing order_items table structure)
      const orderItemsData = validatedItems.map(item => ({
        order_id: order.order_id,
        dish_id: item.dish_id,
        dish_category_id: item.dish_category_id,
        quantity: item.quantity,
        price: item.price,
        is_parcel: orderOptions.is_parcel || false
        // Note: removed 'total' field as it's not in your schema
      }));

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(orderItemsData);

      if (itemsError) {
        // Rollback everything
        await this.rollbackStockReservations(stockReservations);
        await supabase.from('order_table').delete().eq('order_id', order.order_id);
        throw new Error(`Failed to create order items: ${itemsError.message}`);
      }

      // 7. Create audit log
      await supabase.from('audit_logs').insert({
        user_id: userId,
        action: 'CREATE_SECURE_ORDER',
        resource: 'orders',
        resource_id: order.order_id,
        details: {
          items_count: validatedItems.length,
          total_amount: serverCalculatedTotal,
          payment_method,
          payment_verified,
          stock_reservations: stockReservations.length
        },
        created_at: new Date()
      });

      console.log(`✅ Secure order created successfully: ${order.order_id}`);
      
      return {
        success: true,
        data: {
          order_id: order.order_id,
          total_amount: serverCalculatedTotal,
          status: order.order_status,
          payment_status: order.payment_status,
          items_count: validatedItems.length,
          estimated_time: order.estimated_time,
          rz_transaction_id: order.rz_transaction_id // Include your transaction ID
        }
      };
    } catch (error) {
      console.error('Secure order creation error:', error);
      throw error;
    }
  }
}

module.exports = SecureOrderValidator;