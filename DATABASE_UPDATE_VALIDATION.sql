-- UPDATE DATABASE VALIDATION - Execute this in Supabase SQL Editor
-- This adds strict validation to prevent invalid orders in print jobs

-- Drop and recreate the function with enhanced validation
DROP FUNCTION IF EXISTS create_print_job_bulletproof(TEXT, TEXT, TEXT, TEXT);

CREATE OR REPLACE FUNCTION create_print_job_bulletproof(
  p_user_id TEXT,
  p_username TEXT,
  p_kiosk_id TEXT,
  p_orders_data TEXT
) RETURNS INTEGER AS $$
DECLARE
  new_job_id INTEGER;
  parsed_orders JSONB;
  existing_job_id INTEGER;
  user_id_int INTEGER;
  order_item JSONB;
BEGIN
  -- Convert user_id to integer if needed
  BEGIN
    user_id_int := p_user_id::INTEGER;
  EXCEPTION
    WHEN OTHERS THEN
      RAISE EXCEPTION 'Invalid user ID: must be a number';
  END;
  
  -- Validate kiosk_id format
  IF p_kiosk_id IS NULL OR LENGTH(TRIM(p_kiosk_id)) = 0 THEN
    RAISE EXCEPTION 'Kiosk ID is required';
  END IF;
  
  -- Check if kiosk_id exists in kiosk_machines table
  IF NOT EXISTS(SELECT 1 FROM kiosk_machines WHERE kiosk_id = p_kiosk_id AND is_active = true) THEN
    RAISE EXCEPTION 'Invalid kiosk ID: % not found or not active', p_kiosk_id;
  END IF;
  
  -- Validate inputs
  IF p_user_id IS NULL OR LENGTH(TRIM(p_user_id)) = 0 THEN
    RAISE EXCEPTION 'User ID is required';
  END IF;
  
  IF p_username IS NULL OR LENGTH(TRIM(p_username)) = 0 THEN
    RAISE EXCEPTION 'Username is required';  
  END IF;
  
  -- Parse orders data safely and validate order criteria
  BEGIN
    IF p_orders_data IS NULL OR LENGTH(TRIM(p_orders_data)) = 0 THEN
      parsed_orders := '[]'::JSONB;
    ELSE
      parsed_orders := p_orders_data::JSONB;
    END IF;
    
    -- Validate that all orders meet the criteria (PENDING, success payment, not COD)
    IF jsonb_array_length(parsed_orders) > 0 THEN
      FOR order_item IN SELECT * FROM jsonb_array_elements(parsed_orders)
      LOOP
        -- Check order status is PENDING
        IF (order_item->>'order_status') != 'PENDING' THEN
          RAISE EXCEPTION 'Invalid order status: %. Only PENDING orders can be printed.', (order_item->>'order_status');
        END IF;
        
        -- Check payment status is success
        IF (order_item->>'payment_status') != 'success' THEN
          RAISE EXCEPTION 'Invalid payment status: %. Only successful payments can be printed.', (order_item->>'payment_status');
        END IF;
        
        -- Check COD is false
        IF (order_item->>'COD')::BOOLEAN = true THEN
          RAISE EXCEPTION 'COD orders cannot be printed. Order ID: %', (order_item->>'order_id');
        END IF;
      END LOOP;
    END IF;
    
  EXCEPTION
    WHEN OTHERS THEN
      IF SQLERRM LIKE 'Invalid%' OR SQLERRM LIKE 'COD%' THEN
        RAISE; -- Re-raise validation errors
      ELSE
        parsed_orders := '[]'::JSONB; -- For JSON parsing errors, default to empty
      END IF;
  END;
  
  -- Check for existing print job for this user and kiosk in the last 30 minutes
  SELECT id INTO existing_job_id
  FROM print_jobs
  WHERE user_id = user_id_int
    AND kiosk_id = p_kiosk_id
    AND status IN ('pending', 'processing')
    AND (
      created_at > NOW() - INTERVAL '30 minutes'
      OR status = 'pending'
    )
  LIMIT 1;
  
  IF existing_job_id IS NOT NULL THEN
    RAISE EXCEPTION 'Duplicate print job detected. Existing job ID: %. Please wait for current job to complete.', existing_job_id;
  END IF;
  
  -- Clean up any old completed or failed jobs for this user (older than 1 hour)
  DELETE FROM print_jobs 
  WHERE user_id = user_id_int 
    AND kiosk_id = p_kiosk_id
    AND status IN ('completed', 'failed', 'cancelled')
    AND created_at < NOW() - INTERVAL '1 hour';
  
  -- Insert the print job with pending status
  INSERT INTO print_jobs (
    user_id,
    username,
    kiosk_id,
    orders_data,
    status,
    created_at,
    updated_at
  ) VALUES (
    user_id_int,
    p_username,
    p_kiosk_id,
    parsed_orders,
    'pending',  -- Always start with pending status
    NOW(),
    NOW()
  ) RETURNING id INTO new_job_id;
  
  RETURN new_job_id;
  
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Failed to create print job: %', SQLERRM;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant permissions
GRANT EXECUTE ON FUNCTION create_print_job_bulletproof(TEXT, TEXT, TEXT, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION create_print_job_bulletproof(TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- Test the updated function
SELECT 'Updated function with enhanced validation' AS status;