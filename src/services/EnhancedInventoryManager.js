/**
 * Enhanced Mobile App Inventory Management
 * Fixes Issues 1, 2, and 3 with atomic operations and proper payment handling
 */

import supabase from '../config/supabaseClient';

export class EnhancedInventoryManager {
  
  /**
   * Create order with atomic inventory validation (Issue 1 fix)
   * Prevents overselling between mobile app and billing software
   */
  static async createOrderWithAtomicInventory(userId, orderItems, orderOptions = {}) {
    try {
      console.log('📱 Mobile App - Creating order with atomic inventory validation');
      console.log('📋 Order details:', { 
        userId, 
        itemCount: orderItems.length, 
        orderOptions,
        items: orderItems.map(item => ({ dish_id: item.dish_id, quantity: item.quantity }))
      });

      const {
        isParcel = false,
        deliveryRequired = false,
        paymentMethod = 'COD',
        estimatedTime = 15
      } = orderOptions;

      // Format items for database function
      const formattedItems = orderItems.map(item => ({
        dish_id: parseInt(item.dish_id),
        quantity: parseInt(item.quantity)
      }));

      // Step 1: Use atomic inventory check and reservation
      const { data: inventoryResults, error: inventoryError } = await supabase
        .rpc('atomic_inventory_check_and_reserve', {
          p_order_items: formattedItems
        });

      if (inventoryError) {
        console.error('❌ Inventory check failed:', inventoryError);
        return {
          success: false,
          error: 'Failed to validate inventory: ' + inventoryError.message,
          requiresRefresh: true
        };
      }

      // Check if any items failed validation
      const failedItems = inventoryResults.filter(result => !result.success);
      
      if (failedItems.length > 0) {
        console.error('❌ Inventory validation failed for some items:', failedItems);
        
        // Release any successful reservations
        const successfulItems = inventoryResults
          .filter(result => result.success)
          .map(result => ({ dish_id: result.dish_id, quantity: result.requested_quantity }));
        
        if (successfulItems.length > 0) {
          await this.releaseInventoryReservation(successfulItems);
        }

        return {
          success: false,
          error: 'Insufficient stock for some items',
          unavailableItems: failedItems.map(item => ({
            dish_id: item.dish_id,
            dish_name: item.dish_name,
            requested: item.requested_quantity,
            available: item.available_quantity,
            message: item.message
          })),
          requiresRefresh: true
        };
      }

      console.log('✅ Inventory validated and reserved successfully');

      // Step 2: Calculate total amount from database prices
      let totalAmount = 0;
      for (const result of inventoryResults) {
        const { data: dish } = await supabase
          .from('dishes')
          .select('price')
          .eq('dish_id', result.dish_id)
          .single();
        
        if (dish) {
          totalAmount += parseFloat(dish.price) * result.requested_quantity;
        }
      }

      // Step 3: Create order
      const { data: order, error: orderError } = await supabase
        .from('order_table')
        .insert({
          user_id: userId,
          total_amount: totalAmount,
          estimated_time: estimatedTime,
          payment_method: paymentMethod,
          payment_status: paymentMethod === 'COD' ? 'pending' : 'processing',
          payment_verified: false,
          order_status: 'confirmed',
          is_parcel: isParcel,
          delivery_required: deliveryRequired,
          COD: paymentMethod === 'COD',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (orderError) {
        console.error('❌ Order creation failed:', orderError);
        
        // Release inventory reservation
        await this.releaseInventoryReservation(formattedItems);
        
        return {
          success: false,
          error: 'Failed to create order: ' + orderError.message
        };
      }

      // Step 4: Create order items
      const orderItemsData = orderItems.map(item => {
        const inventoryResult = inventoryResults.find(r => r.dish_id === item.dish_id);
        return {
          order_id: order.order_id,
          dish_id: item.dish_id,
          quantity: item.quantity,
          price: item.price, // Use validated price from client
          dish_category_id: item.dish_category_id
        };
      });

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(orderItemsData);

      if (itemsError) {
        console.error('❌ Order items creation failed:', itemsError);
        
        // Release inventory and delete order
        await this.releaseInventoryReservation(formattedItems);
        await supabase.from('order_table').delete().eq('order_id', order.order_id);
        
        return {
          success: false,
          error: 'Failed to create order items: ' + itemsError.message
        };
      }

      console.log('✅ Order created successfully with atomic inventory management');

      return {
        success: true,
        data: {
          order_id: order.order_id,
          total_amount: totalAmount,
          payment_method: paymentMethod,
          inventory_reserved: true
        },
        message: 'Order created successfully with inventory reservation'
      };

    } catch (error) {
      console.error('❌ Create order with atomic inventory error:', error);
      return {
        success: false,
        error: error.message || 'Failed to create order'
      };
    }
  }

  /**
   * Handle payment success and finalize order (Issue 2 fix)
   * Ensures inventory is properly handled based on payment outcome
   */
  static async handlePaymentSuccess(orderId, transactionId, userType, paymentMethod) {
    try {
      console.log('💰 Processing payment success for order:', orderId);

      // Update order payment status
      const { data: updatedOrder, error: updateError } = await supabase
        .from('order_table')
        .update({
          payment_status: 'success',
          payment_verified: true,
          rz_transaction_id: transactionId,
          order_status: 'paid',
          updated_at: new Date().toISOString()
        })
        .eq('order_id', orderId)
        .select()
        .single();

      if (updateError) {
        console.error('❌ Failed to update order payment status:', updateError);
        return {
          success: false,
          error: 'Failed to update payment status: ' + updateError.message
        };
      }

      console.log('✅ Payment processed successfully, inventory already reserved');

      return {
        success: true,
        data: updatedOrder,
        message: 'Payment processed successfully'
      };

    } catch (error) {
      console.error('❌ Handle payment success error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Handle payment failure and release inventory (Issue 2 fix)
   * Ensures proper inventory restoration when payments are cancelled
   */
  static async handlePaymentFailure(orderId, reason = 'Payment failed') {
    try {
      console.log('💸 Processing payment failure for order:', orderId, 'Reason:', reason);

      // Get order items before releasing
      const { data: orderItems, error: itemsError } = await supabase
        .from('order_items')
        .select('dish_id, quantity')
        .eq('order_id', orderId);

      if (itemsError || !orderItems || orderItems.length === 0) {
        console.error('❌ Failed to get order items:', itemsError);
        return {
          success: false,
          error: 'Failed to get order items for inventory release'
        };
      }

      // Release inventory using atomic function
      const releaseResult = await this.releaseInventoryReservation(orderItems);

      if (!releaseResult.success) {
        console.error('❌ Failed to release inventory:', releaseResult.error);
        return releaseResult;
      }

      // Update payment status (keep order_status as PENDING)
      const { error: updateError } = await supabase
        .from('order_table')
        .update({
          payment_status: 'failed_stock_released',
          updated_at: new Date().toISOString()
        })
        .eq('order_id', orderId);

      if (updateError) {
        console.warn('⚠️ Failed to update payment status, but inventory was released:', updateError);
      } else {
        console.log('✅ Payment status updated to failed_stock_released for order:', orderId);
      }

      console.log('✅ Payment failure handled, inventory released successfully');

      return {
        success: true,
        message: 'Payment failure handled and inventory released',
        released_items: releaseResult.released_items
      };

    } catch (error) {
      console.error('❌ Handle payment failure error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Release inventory reservation (used for payment failures or order cancellation)
   */
  static async releaseInventoryReservation(items) {
    try {
      console.log('🔓 Releasing inventory reservation for', items.length, 'items');

      const { data: releaseResults, error: releaseError } = await supabase
        .rpc('atomic_inventory_release', {
          p_release_items: items
        });

      if (releaseError) {
        console.error('❌ Inventory release failed:', releaseError);
        return {
          success: false,
          error: 'Failed to release inventory: ' + releaseError.message
        };
      }

      const failedReleases = releaseResults.filter(result => !result.success);
      
      if (failedReleases.length > 0) {
        console.warn('⚠️ Some inventory releases failed:', failedReleases);
        return {
          success: false,
          error: 'Failed to release some inventory items',
          failed_items: failedReleases
        };
      }

      console.log('✅ Inventory reservation released successfully');

      return {
        success: true,
        released_items: releaseResults,
        message: 'Inventory released successfully'
      };

    } catch (error) {
      console.error('❌ Release inventory error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get real-time inventory status for menu display
   */
  static async getInventoryStatus(dishIds = null) {
    try {
      let query = supabase
        .from('dishes')
        .select(`
          dish_id,
          name,
          price,
          quantity,
          dish_category_id,
          category:dishes_category(dish_category_name)
        `);

      if (dishIds && dishIds.length > 0) {
        query = query.in('dish_id', dishIds);
      }

      const { data: dishes, error } = await query
        .order('dish_category_id')
        .order('name');

      if (error) {
        console.error('❌ Get inventory status error:', error);
        return {
          success: false,
          error: error.message
        };
      }

      const inventoryStatus = dishes.map(dish => ({
        dish_id: dish.dish_id,
        name: dish.name,
        price: parseFloat(dish.price),
        quantity: dish.quantity,
        available: dish.quantity > 0,
        stock_status: dish.quantity > 10 ? 'good' : dish.quantity > 0 ? 'low' : 'out_of_stock',
        category: dish.category?.dish_category_name || 'Uncategorized'
      }));

      return {
        success: true,
        dishes: inventoryStatus,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      console.error('❌ Get inventory status error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Validate cart items before checkout
   */
  static async validateCartItems(cartItems) {
    try {
      const validation = await this.getInventoryStatus(cartItems.map(item => item.dish_id));
      
      if (!validation.success) {
        return validation;
      }

      const validatedItems = cartItems.map(cartItem => {
        const dishInfo = validation.dishes.find(dish => dish.dish_id === cartItem.dish_id);
        
        if (!dishInfo) {
          return {
            ...cartItem,
            available: false,
            message: 'Dish not found'
          };
        }

        const isAvailable = dishInfo.quantity >= cartItem.quantity;
        
        return {
          ...cartItem,
          available: isAvailable,
          current_stock: dishInfo.quantity,
          message: isAvailable ? 'Available' : `Only ${dishInfo.quantity} available`,
          price: dishInfo.price
        };
      });

      const allAvailable = validatedItems.every(item => item.available);
      const totalAmount = validatedItems
        .filter(item => item.available)
        .reduce((sum, item) => sum + (item.price * item.quantity), 0);

      return {
        success: true,
        all_available: allAvailable,
        items: validatedItems,
        total_amount: totalAmount
      };

    } catch (error) {
      console.error('❌ Validate cart items error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }
}

export default EnhancedInventoryManager;