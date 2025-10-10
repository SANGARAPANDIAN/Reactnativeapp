-- Database Performance Optimization for High Concurrency Order System
-- Target: Handle 500+ orders in 45 minutes (11+ orders per minute)
-- Updated to match actual database schema

-- ============================================
-- 1. CRITICAL INDEXES for Order Performance
-- ============================================

-- Index on dishes table for fast stock lookups (based on actual schema)
CREATE INDEX IF NOT EXISTS idx_dishes_stock_lookup 
ON dishes(dish_id, quantity, price);

-- Composite index for order queries
CREATE INDEX IF NOT EXISTS idx_orders_user_status_created 
ON order_table(user_id, order_status, created_at DESC);

-- Index for payment status queries
CREATE INDEX IF NOT EXISTS idx_orders_payment_status 
ON order_table(payment_status, order_status);

-- Index for order items joins
CREATE INDEX IF NOT EXISTS idx_order_items_order_dish 
ON order_items(order_id, dish_id);

-- Index for user queries (performance)
CREATE INDEX IF NOT EXISTS idx_user_table_active_users
ON user_table(user_id, is_active) WHERE is_active = true;

-- ============================================
-- 2. OPTIMIZED ATOMIC STOCK UPDATE FUNCTION
-- ============================================

CREATE OR REPLACE FUNCTION atomic_stock_update_batch(
    dish_updates JSONB
) RETURNS JSONB AS $$
DECLARE
    dish_item JSONB;
    dish_record RECORD;
    insufficient_stock TEXT[] := '{}';
    result JSONB;
BEGIN
    -- Lock dishes table to prevent race conditions
    LOCK TABLE dishes IN SHARE ROW EXCLUSIVE MODE;
    
    -- Validate all stock requirements first (fail fast)
    FOR dish_item IN SELECT * FROM jsonb_array_elements(dish_updates)
    LOOP
        SELECT dish_id, name, quantity, price 
        INTO dish_record
        FROM dishes 
        WHERE dish_id = (dish_item->>'dish_id')::INTEGER;
        
        IF NOT FOUND THEN
            RETURN jsonb_build_object(
                'success', false, 
                'error', 'Dish not found: ' || (dish_item->>'dish_id')
            );
        END IF;
        
        -- Check if dish has valid price (assuming active dishes have price > 0)
        IF dish_record.price <= 0 THEN
            RETURN jsonb_build_object(
                'success', false, 
                'error', 'Dish unavailable: ' || dish_record.name
            );
        END IF;
        
        IF dish_record.quantity < (dish_item->>'quantity')::INTEGER THEN
            insufficient_stock := array_append(
                insufficient_stock, 
                dish_record.name || ' (Available: ' || dish_record.quantity || 
                ', Requested: ' || (dish_item->>'quantity') || ')'
            );
        END IF;
    END LOOP;
    
    -- If any stock is insufficient, return error
    IF array_length(insufficient_stock, 1) > 0 THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Insufficient stock: ' || array_to_string(insufficient_stock, ', ')
        );
    END IF;
    
    -- Update all stock atomically
    FOR dish_item IN SELECT * FROM jsonb_array_elements(dish_updates)
    LOOP
        UPDATE dishes 
        SET quantity = quantity - (dish_item->>'quantity')::INTEGER,
            updated_at = NOW()
        WHERE dish_id = (dish_item->>'dish_id')::INTEGER;
    END LOOP;
    
    RETURN jsonb_build_object('success', true, 'message', 'Stock updated successfully');
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- 3. HIGH-PERFORMANCE ORDER CREATION FUNCTION
-- ============================================

CREATE OR REPLACE FUNCTION create_order_optimized(
    p_user_id INTEGER,
    p_order_items JSONB,
    p_is_parcel BOOLEAN DEFAULT false,
    p_delivery_required BOOLEAN DEFAULT false,
    p_payment_method TEXT DEFAULT 'COD',
    p_payment_status TEXT DEFAULT 'pending',
    p_order_status TEXT DEFAULT 'PENDING'
) RETURNS JSONB AS $$
DECLARE
    new_order_id INTEGER;
    item JSONB;
    total_amount DECIMAL(10,2) := 0;
    stock_updates JSONB := '[]';
    stock_result JSONB;
BEGIN
    -- Start transaction
    BEGIN
        -- Step 1: Prepare stock updates and calculate total
        FOR item IN SELECT * FROM jsonb_array_elements(p_order_items)
        LOOP
            -- Calculate total amount (server-side pricing)
            SELECT price INTO STRICT total_amount 
            FROM dishes 
            WHERE dish_id = (item->>'dish_id')::INTEGER;
            
            total_amount := total_amount + (
                (SELECT price FROM dishes WHERE dish_id = (item->>'dish_id')::INTEGER) * 
                (item->>'quantity')::INTEGER
            );
            
            -- Add to stock updates
            stock_updates := stock_updates || jsonb_build_array(
                jsonb_build_object(
                    'dish_id', item->>'dish_id',
                    'quantity', item->>'quantity'
                )
            );
        END LOOP;
        
        -- Step 2: Atomic stock validation and update
        SELECT atomic_stock_update_batch(stock_updates) INTO stock_result;
        
        IF NOT (stock_result->>'success')::BOOLEAN THEN
            RETURN stock_result;
        END IF;
        
        -- Step 3: Create order record
        INSERT INTO order_table (
            user_id, 
            total_amount, 
            order_status, 
            delivery_required,
            is_parcel,
            payment_method,
            payment_status,
            payment_verified,
            created_at,
            updated_at
        ) VALUES (
            p_user_id,
            total_amount,
            p_order_status,
            p_delivery_required,
            p_is_parcel,
            p_payment_method,
            p_payment_status,
            false,
            NOW(),
            NOW()
        ) RETURNING order_id INTO new_order_id;
        
        -- Step 4: Insert order items (batch insert for performance)
        INSERT INTO order_items (
            order_id, 
            dish_id, 
            quantity, 
            price, 
            is_parcel, 
            dish_category_id
        )
        SELECT 
            new_order_id,
            (item->>'dish_id')::INTEGER,
            (item->>'quantity')::INTEGER,
            d.price,
            p_is_parcel,
            d.dish_category_id
        FROM jsonb_array_elements(p_order_items) AS item
        JOIN dishes d ON d.dish_id = (item->>'dish_id')::INTEGER;
        
        -- Return success
        RETURN jsonb_build_object(
            'success', true,
            'order_id', new_order_id,
            'total_amount', total_amount,
            'message', 'Order created successfully'
        );
        
    EXCEPTION WHEN OTHERS THEN
        -- Rollback happens automatically
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Order creation failed: ' || SQLERRM
        );
    END;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- 4. CONNECTION POOLING SETTINGS
-- ============================================

-- Optimize for high concurrency (adjust based on server capacity)
-- ALTER SYSTEM SET max_connections = 200;
-- ALTER SYSTEM SET shared_buffers = '256MB';
-- ALTER SYSTEM SET effective_cache_size = '1GB';
-- ALTER SYSTEM SET work_mem = '4MB';
-- ALTER SYSTEM SET maintenance_work_mem = '64MB';

-- ============================================
-- 5. MONITORING QUERIES
-- ============================================

-- Monitor order creation performance
CREATE OR REPLACE VIEW order_performance_stats AS
SELECT 
    DATE_TRUNC('minute', created_at) as minute_bucket,
    COUNT(*) as orders_per_minute,
    AVG(total_amount) as avg_order_value,
    MAX(total_amount) as max_order_value
FROM order_table 
WHERE created_at > NOW() - INTERVAL '1 hour'
GROUP BY DATE_TRUNC('minute', created_at)
ORDER BY minute_bucket DESC;

-- Monitor stock levels (updated for actual schema)
CREATE OR REPLACE VIEW low_stock_alert AS
SELECT 
    dish_id,
    name,
    quantity,
    price,
    CASE 
        WHEN quantity = 0 THEN 'OUT_OF_STOCK'
        WHEN quantity < 10 THEN 'LOW_STOCK'
        ELSE 'NORMAL'
    END as stock_status
FROM dishes 
WHERE price > 0  -- Assuming dishes with price > 0 are active
AND quantity < 20
ORDER BY quantity ASC;

-- Monitor system performance
CREATE OR REPLACE VIEW system_health AS
SELECT 
    'orders_last_hour' as metric,
    COUNT(*)::TEXT as value
FROM order_table 
WHERE created_at > NOW() - INTERVAL '1 hour'
UNION ALL
SELECT 
    'avg_orders_per_minute_last_hour',
    ROUND(COUNT(*) / 60.0, 2)::TEXT
FROM order_table 
WHERE created_at > NOW() - INTERVAL '1 hour'
UNION ALL
SELECT 
    'pending_payments',
    COUNT(*)::TEXT
FROM order_table 
WHERE payment_status = 'pending'
AND created_at > NOW() - INTERVAL '2 hours';