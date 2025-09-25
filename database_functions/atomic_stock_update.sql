-- Atomic stock update function for preventing race conditions
-- This function should be created in your Supabase database for optimal performance

CREATE OR REPLACE FUNCTION atomic_stock_update(
    p_dish_id INTEGER,
    p_quantity_needed INTEGER
)
RETURNS TABLE(
    success BOOLEAN,
    dish_name TEXT,
    current_stock INTEGER,
    new_stock INTEGER,
    message TEXT
) 
LANGUAGE plpgsql
AS $$
DECLARE
    v_dish_name TEXT;
    v_current_stock INTEGER;
    v_new_stock INTEGER;
BEGIN
    -- Lock the specific dish row to prevent concurrent modifications
    SELECT name, quantity
    INTO v_dish_name, v_current_stock
    FROM dishes
    WHERE dish_id = p_dish_id
    FOR UPDATE;
    
    -- Check if dish exists
    IF NOT FOUND THEN
        RETURN QUERY SELECT false, '', 0, 0, 'Dish not found'::TEXT;
        RETURN;
    END IF;
    
    -- Check if sufficient stock is available
    IF v_current_stock < p_quantity_needed THEN
        RETURN QUERY SELECT 
            false,
            v_dish_name,
            v_current_stock,
            v_current_stock,
            ('Insufficient stock. Available: ' || v_current_stock || ', Required: ' || p_quantity_needed)::TEXT;
        RETURN;
    END IF;
    
    -- Update the stock atomically
    v_new_stock := v_current_stock - p_quantity_needed;
    
    UPDATE dishes 
    SET quantity = v_new_stock,
        updated_at = NOW()
    WHERE dish_id = p_dish_id;
    
    -- Return success result
    RETURN QUERY SELECT 
        true,
        v_dish_name,
        v_current_stock,
        v_new_stock,
        'Stock updated successfully'::TEXT;
    
EXCEPTION
    WHEN OTHERS THEN
        -- Handle any errors
        RETURN QUERY SELECT 
            false,
            COALESCE(v_dish_name, ''),
            COALESCE(v_current_stock, 0),
            COALESCE(v_current_stock, 0),
            ('Error: ' || SQLERRM)::TEXT;
END;
$$;