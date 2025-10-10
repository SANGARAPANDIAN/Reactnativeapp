-- Security Enhancement Database Migration for RestaurantAppClean
-- Run this script in your Supabase SQL editor
-- Updated to work with existing schema: order_table with rz_transaction_id

-- Create audit logs table for security monitoring
CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES user_table(user_id),
  action VARCHAR(100) NOT NULL,
  resource VARCHAR(50) NOT NULL,
  resource_id INTEGER,
  details JSONB,
  ip_address INET,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON audit_logs(resource);

-- Create payment transactions table if not exists (enhanced version)
CREATE TABLE IF NOT EXISTS payment_transactions (
  id SERIAL PRIMARY KEY,
  transaction_id VARCHAR(255) UNIQUE NOT NULL,
  user_id INTEGER REFERENCES user_table(user_id),
  order_id INTEGER REFERENCES order_table(order_id),
  amount DECIMAL(10,2) NOT NULL,
  payment_method VARCHAR(50) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending',
  gateway_response JSONB,
  razorpay_payment_id VARCHAR(255), -- Link to existing rz_transaction_id
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for payment transactions
CREATE INDEX IF NOT EXISTS idx_payment_transactions_user_id ON payment_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_transaction_id ON payment_transactions(transaction_id);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_status ON payment_transactions(status);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_razorpay_id ON payment_transactions(razorpay_payment_id);

-- Enable Row Level Security (RLS) on sensitive tables
-- Using your existing table names
ALTER TABLE order_table ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for order_table (users can only see their own orders)
DROP POLICY IF EXISTS user_own_orders ON order_table;
CREATE POLICY user_own_orders ON order_table 
  FOR ALL 
  USING (user_id = (current_setting('request.jwt.claims', true)::json->>'user_id')::integer);

-- Create RLS policies for order_items (linked to order_table)
DROP POLICY IF EXISTS user_own_order_items ON order_items;
CREATE POLICY user_own_order_items ON order_items 
  FOR ALL 
  USING (order_id IN (
    SELECT order_id FROM order_table 
    WHERE user_id = (current_setting('request.jwt.claims', true)::json->>'user_id')::integer
  ));

-- Create RLS policies for payment_transactions
DROP POLICY IF EXISTS user_own_payment_transactions ON payment_transactions;
CREATE POLICY user_own_payment_transactions ON payment_transactions 
  FOR ALL 
  USING (user_id = (current_setting('request.jwt.claims', true)::json->>'user_id')::integer);

-- Create RLS policies for audit_logs (users can only see their own logs, admins can see all)
DROP POLICY IF EXISTS user_own_audit_logs ON audit_logs;
CREATE POLICY user_own_audit_logs ON audit_logs 
  FOR SELECT 
  USING (
    user_id = (current_setting('request.jwt.claims', true)::json->>'user_id')::integer 
    OR 
    (current_setting('request.jwt.claims', true)::json->>'role') = 'admin'
  );

-- Add security-related columns to existing tables if they don't exist
DO $$
BEGIN
  -- Add is_active column to user_table if it doesn't exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_table' AND column_name = 'is_active') THEN
    ALTER TABLE user_table ADD COLUMN is_active BOOLEAN DEFAULT true;
  END IF;

  -- Add email column to user_table if it doesn't exist (for payment notifications)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_table' AND column_name = 'email') THEN
    ALTER TABLE user_table ADD COLUMN email VARCHAR(255);
  END IF;

  -- Add phone column to user_table if it doesn't exist (for payment notifications)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_table' AND column_name = 'phone') THEN
    ALTER TABLE user_table ADD COLUMN phone VARCHAR(20);
  END IF;

  -- Note: Your order_table already has:
  -- - rz_transaction_id String? (perfect for Razorpay integration)
  -- - payment_status String? (for tracking payment status)
  -- - COD Boolean (for COD orders)
  -- - created_at DateTime? (timestamp)
  -- So we don't need to add these columns

  -- Add updated_at column to order_table if it doesn't exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'order_table' AND column_name = 'updated_at') THEN
    ALTER TABLE order_table ADD COLUMN updated_at TIMESTAMPTZ DEFAULT NOW();
  END IF;

  -- Add payment_verified column to order_table if it doesn't exist (for student verification)
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'order_table' AND column_name = 'payment_verified') THEN
    ALTER TABLE order_table ADD COLUMN payment_verified BOOLEAN DEFAULT false;
  END IF;

  -- Add estimated_time column to order_table if it doesn't exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'order_table' AND column_name = 'estimated_time') THEN
    ALTER TABLE order_table ADD COLUMN estimated_time INTEGER DEFAULT 15;
  END IF;

  -- Add total_amount column to order_table if it doesn't exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'order_table' AND column_name = 'total_amount') THEN
    ALTER TABLE order_table ADD COLUMN total_amount DECIMAL(10,2);
  END IF;

  -- Add payment_method column to order_table if it doesn't exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'order_table' AND column_name = 'payment_method') THEN
    ALTER TABLE order_table ADD COLUMN payment_method VARCHAR(50) DEFAULT 'COD';
  END IF;
END
$$;

-- Create triggers to automatically update updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Add triggers for automatic timestamp updates (using your existing table names)
DROP TRIGGER IF EXISTS update_order_table_updated_at ON order_table;
CREATE TRIGGER update_order_table_updated_at 
    BEFORE UPDATE ON order_table 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_payment_transactions_updated_at ON payment_transactions;
CREATE TRIGGER update_payment_transactions_updated_at 
    BEFORE UPDATE ON payment_transactions 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();

-- Create function to validate user permissions
CREATE OR REPLACE FUNCTION validate_user_permissions(check_user_id INTEGER, required_role TEXT DEFAULT 'customer')
RETURNS BOOLEAN AS $$
DECLARE
  user_record RECORD;
BEGIN
  SELECT user_id, role, is_active INTO user_record
  FROM user_table 
  WHERE user_id = check_user_id;
  
  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;
  
  IF NOT user_record.is_active THEN
    RETURN FALSE;
  END IF;
  
  IF required_role = 'admin' AND user_record.role != 'admin' THEN
    RETURN FALSE;
  END IF;
  
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Create function for secure order creation with stock validation
-- Updated to work with your existing order_table schema
CREATE OR REPLACE FUNCTION create_secure_order(
  p_user_id INTEGER,
  p_order_items JSONB,
  p_total_amount DECIMAL,
  p_payment_method VARCHAR DEFAULT 'COD',
  p_estimated_time INTEGER DEFAULT 15,
  p_is_parcel BOOLEAN DEFAULT FALSE,
  p_payment_verified BOOLEAN DEFAULT FALSE,
  p_rz_transaction_id VARCHAR DEFAULT NULL
)
RETURNS JSONB AS $$
DECLARE
  v_order_id INTEGER;
  v_item JSONB;
  v_dish RECORD;
  v_calculated_total DECIMAL := 0;
  result JSONB;
BEGIN
  -- Validate user permissions
  IF NOT validate_user_permissions(p_user_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'User not authorized');
  END IF;
  
  -- Validate each order item and calculate server-side total
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_order_items)
  LOOP
    SELECT dish_id, name, price, quantity 
    INTO v_dish
    FROM dishes 
    WHERE dish_id = (v_item->>'dish_id')::INTEGER;
    
    IF NOT FOUND THEN
      RETURN jsonb_build_object('success', false, 'error', 'Dish not found: ' || (v_item->>'dish_id'));
    END IF;
    
    IF v_dish.quantity < (v_item->>'quantity')::INTEGER THEN
      RETURN jsonb_build_object('success', false, 'error', 'Insufficient stock for: ' || v_dish.name);
    END IF;
    
    v_calculated_total := v_calculated_total + (v_dish.price * (v_item->>'quantity')::INTEGER);
  END LOOP;
  
  -- Validate total amount
  IF ABS(v_calculated_total - p_total_amount) > 0.01 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Price mismatch detected');
  END IF;
  
  -- Create the order using your existing order_table structure
  INSERT INTO order_table (
    user_id, total_amount, estimated_time, payment_method, 
    payment_status, payment_verified, rz_transaction_id, order_status, 
    is_parcel, delivery_required, COD, created_at, updated_at
  ) VALUES (
    p_user_id, v_calculated_total, p_estimated_time, p_payment_method,
    CASE WHEN p_payment_method = 'COD' THEN 'pending' ELSE 'processing' END,
    p_payment_verified, p_rz_transaction_id, 'confirmed', p_is_parcel, 
    false, -- delivery_required default
    CASE WHEN p_payment_method = 'COD' THEN true ELSE false END,
    NOW(), NOW()
  ) RETURNING order_id INTO v_order_id;
  
  -- Create order items and atomically update stock
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_order_items)
  LOOP
    -- Atomically reduce stock
    UPDATE dishes 
    SET quantity = quantity - (v_item->>'quantity')::INTEGER
    WHERE dish_id = (v_item->>'dish_id')::INTEGER 
      AND quantity >= (v_item->>'quantity')::INTEGER;
    
    IF NOT FOUND THEN
      -- Rollback the order if stock update failed
      DELETE FROM order_table WHERE order_id = v_order_id;
      RETURN jsonb_build_object('success', false, 'error', 'Stock update failed for dish: ' || (v_item->>'dish_id'));
    END IF;
    
    -- Insert order item with dish_category_id
    INSERT INTO order_items (order_id, dish_id, dish_category_id, quantity, price, is_parcel)
    SELECT v_order_id, d.dish_id, d.dish_category_id, (v_item->>'quantity')::INTEGER, 
           d.price, p_is_parcel
    FROM dishes d 
    WHERE d.dish_id = (v_item->>'dish_id')::INTEGER;
  END LOOP;
  
  -- Create payment transaction record if it's a paid order
  IF p_payment_method != 'COD' AND p_rz_transaction_id IS NOT NULL THEN
    INSERT INTO payment_transactions (
      transaction_id, user_id, order_id, amount, payment_method, 
      status, razorpay_payment_id, created_at, updated_at
    ) VALUES (
      p_rz_transaction_id, p_user_id, v_order_id, v_calculated_total, 
      p_payment_method, 'completed', p_rz_transaction_id, NOW(), NOW()
    );
  END IF;
  
  RETURN jsonb_build_object(
    'success', true, 
    'data', jsonb_build_object(
      'order_id', v_order_id,
      'total_amount', v_calculated_total,
      'status', 'confirmed'
    )
  );
  
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$ LANGUAGE plpgsql;

-- Insert initial audit log for migration
INSERT INTO audit_logs (user_id, action, resource, details, created_at)
VALUES (
  NULL, 
  'SECURITY_MIGRATION', 
  'database', 
  jsonb_build_object('version', '1.0.0', 'description', 'Security enhancements applied'),
  NOW()
);

-- Create admin user if it doesn't exist (for testing)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM user_table WHERE username = 'admin') THEN
    INSERT INTO user_table (username, password_hash, role, user_type, is_active, created_at)
    VALUES (
      'admin',
      '$2b$12$dummy.hash.for.initial.admin.setup', -- Change this in production
      'admin',
      1,
      true,
      NOW()
    );
  END IF;
END
$$;

-- Display success message
SELECT 
  'Security migration completed successfully!' as message,
  NOW() as completed_at;