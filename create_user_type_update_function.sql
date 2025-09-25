-- Create SQL function to update user type
-- This bypasses potential RLS issues and provides better control
-- Run this in Supabase SQL Editor

CREATE OR REPLACE FUNCTION update_user_type(user_id_param INTEGER, user_type_param INTEGER)
RETURNS JSON AS $$
DECLARE
    result JSON;
    updated_user RECORD;
BEGIN
    -- Validate input parameters
    IF user_id_param IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'User ID is required');
    END IF;
    
    IF user_type_param IS NULL OR user_type_param NOT IN (1, 2, 3) THEN
        RETURN json_build_object('success', false, 'error', 'User type must be 1, 2, or 3');
    END IF;
    
    -- Check if user exists
    IF NOT EXISTS (SELECT 1 FROM user_table WHERE user_id = user_id_param) THEN
        RETURN json_build_object('success', false, 'error', 'User not found');
    END IF;
    
    -- Update user type
    UPDATE user_table 
    SET 
        user_type = user_type_param,
        updated_at = CURRENT_TIMESTAMP
    WHERE user_id = user_id_param;
    
    -- Get updated user data
    SELECT user_id, username, user_type, updated_at
    INTO updated_user
    FROM user_table
    WHERE user_id = user_id_param;
    
    -- Return success result
    RETURN json_build_object(
        'success', true,
        'data', json_build_object(
            'user_id', updated_user.user_id,
            'username', updated_user.username,
            'user_type', updated_user.user_type,
            'updated_at', updated_user.updated_at
        ),
        'message', 'User type updated successfully'
    );
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN json_build_object(
            'success', false,
            'error', SQLERRM,
            'detail', 'Database error occurred during user type update'
        );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION update_user_type(INTEGER, INTEGER) TO anon;
GRANT EXECUTE ON FUNCTION update_user_type(INTEGER, INTEGER) TO authenticated;

-- Test the function (uncomment to test)
-- SELECT update_user_type(1, 2); -- Update user 1 to Boys Hosteller
