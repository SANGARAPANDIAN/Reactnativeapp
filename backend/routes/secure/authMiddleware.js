// Enhanced Security Authentication Middleware for RestaurantAppClean
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

// JWT Secret
const JWT_SECRET = process.env.JWT_SECRET || 'your-super-secure-jwt-secret-minimum-256-bits';

/**
 * Enhanced authentication middleware with student access controls
 */
const authenticateSecureOrder = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Authentication token required',
        code: 'AUTH_TOKEN_MISSING'
      });
    }

    // Verify JWT token
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (jwtError) {
      return res.status(401).json({
        success: false,
        error: 'Invalid authentication token',
        code: 'AUTH_TOKEN_INVALID'
      });
    }

    // Get user from database (don't trust client data)
    const { data: user, error: userError } = await supabase
      .from('user_table')
      .select(`
        user_id,
        username,
        role,
        user_type,
        is_active,
        created_at
      `)
      .eq('user_id', decoded.user_id)
      .single();

    if (userError || !user) {
      return res.status(401).json({
        success: false,
        error: 'User not found or invalid',
        code: 'USER_NOT_FOUND'
      });
    }

    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        error: 'Account is deactivated',
        code: 'ACCOUNT_DEACTIVATED'
      });
    }

    // Enhanced student access control based on payment status
    if (user.role === 'student') {
      // Students are allowed for COD orders but must have payment verification for other methods
      const paymentMethod = req.body.payment_method || req.body.paymentMethod;
      
      if (paymentMethod && paymentMethod.toLowerCase() !== 'cod') {
        // For non-COD payments, check if payment is pre-verified
        const paymentVerified = req.body.payment_verified || req.body.paymentVerified;
        
        if (!paymentVerified) {
          return res.status(403).json({
            success: false,
            error: 'Students must complete payment before placing orders',
            code: 'STUDENT_PAYMENT_REQUIRED',
            details: 'Payment verification required for non-COD orders'
          });
        }
      }
    }

    // Add user info to request
    req.user = user;
    req.authToken = token;
    
    // Log successful authentication for audit
    console.log(`✅ User authenticated: ${user.username} (${user.role}) - IP: ${req.ip}`);
    
    next();
  } catch (error) {
    console.error('Authentication middleware error:', error);
    return res.status(500).json({
      success: false,
      error: 'Authentication service error',
      code: 'AUTH_SERVICE_ERROR'
    });
  }
};

/**
 * Rate limiting middleware for order creation
 */
const orderRateLimiter = (windowMs = 15 * 60 * 1000, maxAttempts = 5) => {
  const attempts = new Map();

  return (req, res, next) => {
    const key = `${req.ip}-${req.user?.user_id}`;
    const now = Date.now();
    const windowStart = now - windowMs;

    // Clean old attempts
    if (attempts.has(key)) {
      attempts.set(key, attempts.get(key).filter(time => time > windowStart));
    }

    const userAttempts = attempts.get(key) || [];
    
    if (userAttempts.length >= maxAttempts) {
      return res.status(429).json({
        success: false,
        error: 'Too many order attempts. Please wait before trying again.',
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfter: Math.ceil((userAttempts[0] + windowMs - now) / 1000)
      });
    }

    // Record this attempt
    userAttempts.push(now);
    attempts.set(key, userAttempts);

    next();
  };
};

/**
 * Request signature validation for critical operations
 */
const validateRequestSignature = (req, res, next) => {
  const signature = req.headers['x-request-signature'];
  const timestamp = req.headers['x-request-timestamp'];
  
  if (!signature || !timestamp) {
    return res.status(400).json({
      success: false,
      error: 'Missing request signature or timestamp',
      code: 'SIGNATURE_MISSING'
    });
  }

  // Check timestamp (prevent replay attacks)
  const now = Date.now();
  const requestTime = parseInt(timestamp);
  
  if (isNaN(requestTime) || Math.abs(now - requestTime) > 300000) { // 5 minutes
    return res.status(400).json({
      success: false,
      error: 'Request timestamp expired or invalid',
      code: 'TIMESTAMP_INVALID'
    });
  }

  // Verify signature
  const crypto = require('crypto');
  const signingSecret = process.env.REQUEST_SIGNING_SECRET || 'your-request-signing-secret';
  const payload = JSON.stringify(req.body) + timestamp;
  const expectedSignature = crypto
    .createHmac('sha256', signingSecret)
    .update(payload)
    .digest('hex');

  if (signature !== expectedSignature) {
    return res.status(400).json({
      success: false,
      error: 'Invalid request signature',
      code: 'SIGNATURE_INVALID'
    });
  }

  next();
};

/**
 * Audit logging middleware
 */
const auditLogger = async (req, res, next) => {
  const originalSend = res.send;
  
  res.send = function(data) {
    // Log the audit trail
    const auditData = {
      user_id: req.user?.user_id,
      action: req.route?.path || req.path,
      method: req.method,
      ip_address: req.ip,
      user_agent: req.headers['user-agent'],
      request_body: req.body,
      response_status: res.statusCode,
      timestamp: new Date()
    };

    // Store audit log (async, don't block response)
    setImmediate(async () => {
      try {
        await supabase.from('audit_logs').insert(auditData);
      } catch (error) {
        console.error('Failed to log audit:', error);
      }
    });

    originalSend.call(this, data);
  };

  next();
};

module.exports = {
  authenticateSecureOrder,
  orderRateLimiter,
  validateRequestSignature,
  auditLogger
};