-- Simple RPC function to reduce dish quantities
-- Run this in Supabase SQL Editor

-- Create a simple function to reduce dish quantity
CREATE OR REPLACE FUNCTION reduce_dish_quantity(
    dish_id_param INTEGER,
    quantity_to_reduce INTEGER
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    current_qty INTEGER;
    new_qty INTEGER;
    result JSON;
BEGIN
    -- Get current quantity
    SELECT quantity INTO current_qty 
    FROM dishes 
    WHERE dish_id = dish_id_param;
    
    -- Check if dish exists
    IF current_qty IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Dish not found');
    END IF;
    
    -- Calculate new quantity (minimum 0)
    new_qty := GREATEST(0, current_qty - quantity_to_reduce);
    
    -- Update the quantity
    UPDATE dishes 
    SET quantity = new_qty 
    WHERE dish_id = dish_id_param;
    
    -- Return success with details
    RETURN json_build_object(
        'success', true, 
        'dish_id', dish_id_param,
        'old_quantity', current_qty,
        'new_quantity', new_qty,
        'reduced_by', quantity_to_reduce
    );
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN json_build_object('success', false, 'error', SQLERRM);
END;
$$;

-- Grant execute permission to all roles
GRANT EXECUTE ON FUNCTION reduce_dish_quantity TO anon;
GRANT EXECUTE ON FUNCTION reduce_dish_quantity TO authenticated;
GRANT EXECUTE ON FUNCTION reduce_dish_quantity TO service_role;

-- Test the function
SELECT reduce_dish_quantity(15, 1);
