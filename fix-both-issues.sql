-- COMPREHENSIVE SOLUTION FOR BOTH ISSUES
-- Run this entire script in your Supabase SQL Editor

-- ===================================================================
-- PART 1: Fix Dish Quantity Reduction (Permission Issue)
-- ===================================================================

-- Create RPC function to reduce dish quantities with proper permissions
-- Drop existing function if it exists (to handle return type changes)
DROP FUNCTION IF EXISTS reduce_dish_quantity(integer, integer);

CREATE OR REPLACE FUNCTION reduce_dish_quantity(
    dish_id_param INTEGER,
    quantity_to_reduce INTEGER
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER -- This runs with database owner permissions
AS $$
DECLARE
    current_qty INTEGER;
    new_qty INTEGER;
    dish_name TEXT;
    result JSON;
BEGIN
    -- Get current quantity and name
    SELECT quantity, name INTO current_qty, dish_name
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
        'dish_name', dish_name,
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

-- ===================================================================
-- PART 2: Fix COD Logic (User Type Restrictions)
-- ===================================================================

-- Ensure user_table has proper user_type values
-- 1 = Day Scholar (no COD)
-- 2 = Boys Hosteller (no COD) 
-- 3 = Girls Hosteller (COD allowed after 5:30 PM)

-- Update any NULL user_type values to default (Day Scholar)
UPDATE user_table 
SET user_type = 1 
WHERE user_type IS NULL;

-- Drop existing function if it exists (to handle return type changes)
DROP FUNCTION IF EXISTS is_cod_allowed(integer);

-- Create function to check COD eligibility
CREATE OR REPLACE FUNCTION is_cod_allowed(
    user_id_param INTEGER
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    user_type_val INTEGER;
    current_hour INTEGER;
    current_minute INTEGER;
    result JSON;
BEGIN
    -- Get user type
    SELECT user_type INTO user_type_val
    FROM user_table 
    WHERE user_id = user_id_param;
    
    -- Check if user exists
    IF user_type_val IS NULL THEN
        RETURN json_build_object('allowed', false, 'reason', 'User not found');
    END IF;
    
    -- Get current IST time (hour and minute)
    SELECT 
        EXTRACT(HOUR FROM (NOW() AT TIME ZONE 'Asia/Kolkata')),
        EXTRACT(MINUTE FROM (NOW() AT TIME ZONE 'Asia/Kolkata'))
    INTO current_hour, current_minute;
    
    -- COD Logic:
    -- 1 = Day Scholar: No COD allowed
    -- 2 = Boys Hosteller: No COD allowed
    -- 3 = Girls Hosteller: COD allowed only after 5:30 PM IST
    
    CASE user_type_val
        WHEN 1 THEN
            RETURN json_build_object(
                'allowed', false, 
                'reason', 'Day Scholars must pay online',
                'user_type', 'Day Scholar'
            );
        WHEN 2 THEN
            RETURN json_build_object(
                'allowed', false, 
                'reason', 'Boys Hostellers must pay online',
                'user_type', 'Boys Hosteller'
            );
        WHEN 3 THEN
            -- Girls Hosteller: Check time restriction
            IF (current_hour > 17) OR (current_hour = 17 AND current_minute >= 30) THEN
                RETURN json_build_object(
                    'allowed', true, 
                    'reason', 'COD available for Girls Hostellers after 5:30 PM',
                    'user_type', 'Girls Hosteller'
                );
            ELSE
                RETURN json_build_object(
                    'allowed', false, 
                    'reason', 'COD for Girls Hostellers only after 5:30 PM IST',
                    'user_type', 'Girls Hosteller'
                );
            END IF;
        ELSE
            RETURN json_build_object(
                'allowed', false, 
                'reason', 'Unknown user type',
                'user_type', 'Unknown'
            );
    END CASE;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION is_cod_allowed TO anon;
GRANT EXECUTE ON FUNCTION is_cod_allowed TO authenticated;
GRANT EXECUTE ON FUNCTION is_cod_allowed TO service_role;

-- ===================================================================
-- PART 2B: Smart Quantity Reduction Function
-- ===================================================================

-- Create function to check if quantity should be reduced based on business logic
CREATE OR REPLACE FUNCTION should_reduce_quantity(
    user_type_param INTEGER,
    payment_method_param TEXT,
    payment_status_param TEXT
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    current_hour INTEGER;
    current_minute INTEGER;
    is_after_530pm BOOLEAN;
    should_reduce BOOLEAN := false;
    reason_text TEXT;
BEGIN
    -- Get current IST time
    SELECT 
        EXTRACT(HOUR FROM (NOW() AT TIME ZONE 'Asia/Kolkata')),
        EXTRACT(MINUTE FROM (NOW() AT TIME ZONE 'Asia/Kolkata'))
    INTO current_hour, current_minute;
    
    -- Check if it's after 5:30 PM IST
    is_after_530pm := (current_hour > 17) OR (current_hour = 17 AND current_minute >= 30);
    
    -- Business Logic for Quantity Reduction:
    CASE user_type_param
        WHEN 1, 2 THEN
            -- Day Scholar (1) or Boys Hosteller (2): Only reduce on successful payment
            IF payment_status_param = 'success' THEN
                should_reduce := true;
                reason_text := CASE 
                    WHEN user_type_param = 1 THEN 'Day Scholar - Online payment successful'
                    ELSE 'Boys Hosteller - Online payment successful'
                END;
            ELSE
                reason_text := CASE 
                    WHEN user_type_param = 1 THEN 'Day Scholar - Waiting for payment success'
                    ELSE 'Boys Hosteller - Waiting for payment success'
                END;
            END IF;
            
        WHEN 3 THEN
            -- Girls Hosteller (3): Complex logic based on time and payment method
            IF payment_method_param = 'COD' AND is_after_530pm THEN
                -- COD after 5:30 PM - reduce immediately (even if status is pending)
                should_reduce := true;
                reason_text := 'Girls Hosteller - COD after 5:30 PM (immediate reduction)';
            ELSIF payment_method_param = 'Razorpay' OR NOT is_after_530pm THEN
                -- Razorpay payment OR before 5:30 PM - reduce only on success
                IF payment_status_param = 'success' THEN
                    should_reduce := true;
                    reason_text := 'Girls Hosteller - ' || 
                        CASE 
                            WHEN payment_method_param = 'Razorpay' THEN 'Razorpay payment successful'
                            ELSE 'Before 5:30 PM payment successful'
                        END;
                ELSE
                    reason_text := 'Girls Hosteller - ' || 
                        CASE 
                            WHEN payment_method_param = 'Razorpay' THEN 'Razorpay waiting for payment success'
                            ELSE 'Before 5:30 PM waiting for payment success'
                        END;
                END IF;
            END IF;
            
        ELSE
            reason_text := 'Unknown user type - no reduction';
    END CASE;
    
    RETURN json_build_object(
        'should_reduce', should_reduce,
        'reason', reason_text,
        'user_type', user_type_param,
        'payment_method', payment_method_param,
        'payment_status', payment_status_param,
        'is_after_530pm', is_after_530pm,
        'current_ist_time', (NOW() AT TIME ZONE 'Asia/Kolkata')::TEXT
    );
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION should_reduce_quantity TO anon;
GRANT EXECUTE ON FUNCTION should_reduce_quantity TO authenticated;
GRANT EXECUTE ON FUNCTION should_reduce_quantity TO service_role;

-- ===================================================================
-- PART 3: Test Functions
-- ===================================================================

-- Test the functions (replace user_id and dish_id with actual values)
SELECT 'Testing reduce_dish_quantity function:' as test_section;
SELECT reduce_dish_quantity(15, 1) as dish_quantity_test;

SELECT 'Testing COD eligibility function:' as test_section;
SELECT is_cod_allowed(50) as cod_eligibility_test;

SELECT 'Testing smart quantity reduction logic:' as test_section;
-- Test different scenarios
SELECT should_reduce_quantity(1, 'Razorpay', 'success') as day_scholar_razorpay_success;
SELECT should_reduce_quantity(2, 'Razorpay', 'pending') as boys_hosteller_razorpay_pending;
SELECT should_reduce_quantity(3, 'COD', 'pending') as girls_hosteller_cod_pending;
SELECT should_reduce_quantity(3, 'Razorpay', 'success') as girls_hosteller_razorpay_success;

-- ===================================================================
-- PART 4: Verify Setup
-- ===================================================================

-- Check user types in your database
SELECT 
    user_id, 
    username, 
    user_type,
    CASE user_type 
        WHEN 1 THEN 'Day Scholar'
        WHEN 2 THEN 'Boys Hosteller' 
        WHEN 3 THEN 'Girls Hosteller'
        ELSE 'Unknown'
    END as user_type_name
FROM user_table 
ORDER BY user_id 
LIMIT 10;

-- Check current IST time
SELECT 
    NOW() AT TIME ZONE 'Asia/Kolkata' as current_ist_time,
    EXTRACT(HOUR FROM (NOW() AT TIME ZONE 'Asia/Kolkata')) as current_hour,
    EXTRACT(MINUTE FROM (NOW() AT TIME ZONE 'Asia/Kolkata')) as current_minute;

-- Check the actual column names in order_table
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'order_table' 
ORDER BY ordinal_position;

-- Show recent orders (without COD column first to avoid error)
SELECT 
    order_id,
    user_id,
    order_status,
    payment_status,
    created_at
FROM order_table 
ORDER BY order_id DESC 
LIMIT 5;

-- If COD column exists, uncomment the line below after checking column names above:
-- SELECT order_id, user_id, COD, order_status FROM order_table ORDER BY order_id DESC LIMIT 3;
