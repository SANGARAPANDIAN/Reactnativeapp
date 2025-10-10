// Secure Order Routes for RestaurantAppClean
const express = require('express');
const router = express.Router();
const { 
  authenticateSecureOrder, 
  orderRateLimiter, 
  validateRequestSignature, 
  auditLogger 
} = require('./authMiddleware');
const SecureOrderValidator = require('./orderValidator');

// Apply middleware to all routes
router.use(auditLogger);

/**
 * POST /api/secure/orders/create
 * Create a new order with full security validation
 */
router.post('/create',
  orderRateLimiter(), // Rate limiting
  authenticateSecureOrder, // Authentication & student controls
  validateRequestSignature, // Request signature validation
  async (req, res) => {
    try {
      const { orderItems, totalAmount, estimatedTime, paymentMethod, paymentVerified, paymentId } = req.body;
      const userId = req.user.user_id; // Use authenticated user ID

      console.log(`🔒 Secure order creation request from user ${userId} (${req.user.username})`);

      // Validate required fields
      if (!orderItems || !Array.isArray(orderItems) || orderItems.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'Order items are required',
          code: 'INVALID_ORDER_ITEMS'
        });
      }

      if (!totalAmount || totalAmount <= 0) {
        return res.status(400).json({
          success: false,
          error: 'Valid total amount is required',
          code: 'INVALID_TOTAL_AMOUNT'
        });
      }

      // Prepare order options
      const orderOptions = {
        payment_method: paymentMethod || 'COD',
        payment_verified: paymentVerified || false,
        payment_id: paymentId || null,
        estimated_time: estimatedTime || 15,
        is_parcel: req.body.isParcel || false,
        delivery_required: req.body.deliveryRequired || false
      };

      // Create secure order using validation service
      const result = await SecureOrderValidator.createSecureOrder(
        userId,
        orderItems,
        orderOptions
      );

      // Validate client total against server total
      SecureOrderValidator.validatePaymentAmount(totalAmount, result.data.total_amount);

      console.log(`✅ Secure order created: ${result.data.order_id} for user ${req.user.username}`);

      res.status(201).json({
        success: true,
        message: 'Order created successfully',
        data: result.data
      });

    } catch (error) {
      console.error('Secure order creation error:', error);

      // Handle specific error types
      if (error.message.includes('Insufficient stock')) {
        return res.status(409).json({
          success: false,
          error: error.message,
          code: 'INSUFFICIENT_STOCK'
        });
      }

      if (error.message.includes('Price mismatch')) {
        return res.status(400).json({
          success: false,
          error: error.message,
          code: 'PRICE_MISMATCH'
        });
      }

      if (error.message.includes('Students must complete payment')) {
        return res.status(403).json({
          success: false,
          error: error.message,
          code: 'STUDENT_PAYMENT_REQUIRED'
        });
      }

      res.status(500).json({
        success: false,
        error: 'Failed to create order',
        code: 'ORDER_CREATION_FAILED',
        details: process.env.NODE_ENV === 'development' ? error.message : undefined
      });
    }
  }
);

/**
 * POST /api/secure/orders/validate-cart
 * Validate cart items and pricing before checkout
 */
router.post('/validate-cart',
  authenticateSecureOrder,
  async (req, res) => {
    try {
      const { items } = req.body;
      const userId = req.user.user_id;

      if (!items || !Array.isArray(items)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid cart items',
          code: 'INVALID_CART_ITEMS'
        });
      }

      // Validate items without creating order
      const { validatedItems, serverCalculatedTotal } = await SecureOrderValidator.validateOrderItems(items, userId);

      res.json({
        success: true,
        data: {
          valid: true,
          items: validatedItems.map(item => ({
            dish_id: item.dish_id,
            dish_name: item.dish_name,
            quantity: item.quantity,
            price: item.price,
            total: item.total,
            available_stock: item.original_stock
          })),
          total: serverCalculatedTotal,
          items_count: validatedItems.length
        }
      });

    } catch (error) {
      console.error('Cart validation error:', error);
      
      res.status(400).json({
        success: false,
        error: error.message,
        code: 'CART_VALIDATION_FAILED',
        data: { valid: false }
      });
    }
  }
);

/**
 * POST /api/secure/payments/verify
 * Verify payment for student orders
 */
router.post('/payments/verify',
  authenticateSecureOrder,
  async (req, res) => {
    try {
      const { payment_id, amount } = req.body;
      const userId = req.user.user_id;

      if (!payment_id) {
        return res.status(400).json({
          success: false,
          error: 'Payment ID is required',
          code: 'PAYMENT_ID_REQUIRED'
        });
      }

      // Verify payment exists and belongs to user
      const isValid = await SecureOrderValidator.verifyStudentPayment(payment_id, userId);

      if (!isValid) {
        return res.status(400).json({
          success: false,
          error: 'Payment verification failed',
          code: 'PAYMENT_VERIFICATION_FAILED'
        });
      }

      res.json({
        success: true,
        data: {
          verified: true,
          payment_id,
          message: 'Payment verified successfully'
        }
      });

    } catch (error) {
      console.error('Payment verification error:', error);
      
      res.status(500).json({
        success: false,
        error: 'Payment verification service error',
        code: 'PAYMENT_SERVICE_ERROR'
      });
    }
  }
);

/**
 * GET /api/secure/orders/user/:userId
 * Get user's orders with security validation
 */
router.get('/user/:userId',
  authenticateSecureOrder,
  async (req, res) => {
    try {
      const requestedUserId = parseInt(req.params.userId);
      const authenticatedUserId = req.user.user_id;

      // Users can only access their own orders (unless admin)
      if (requestedUserId !== authenticatedUserId && req.user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          error: 'Access denied: Can only view your own orders',
          code: 'ACCESS_DENIED'
        });
      }

      const { createClient } = require('@supabase/supabase-js');
      const supabaseUrl = process.env.SUPABASE_URL;
      const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      const supabase = createClient(supabaseUrl, supabaseServiceKey);

      const { data: orders, error } = await supabase
        .from('order_table') // Using your existing table name
        .select(`
          order_id,
          total_amount,
          estimated_time,
          payment_method,
          payment_status,
          order_status,
          rz_transaction_id,
          created_at,
          order_items (
            dish_id,
            quantity,
            price,
            is_parcel,
            dishes (
              name,
              dish_category_id,
              category:dishes_category (
                dish_category_name
              )
            )
          )
        `)
        .eq('user_id', requestedUserId)
        .order('created_at', { ascending: false });

      if (error) {
        throw new Error(error.message);
      }

      res.json({
        success: true,
        data: orders || []
      });

    } catch (error) {
      console.error('Get user orders error:', error);
      
      res.status(500).json({
        success: false,
        error: 'Failed to fetch orders',
        code: 'FETCH_ORDERS_FAILED'
      });
    }
  }
);

module.exports = router;