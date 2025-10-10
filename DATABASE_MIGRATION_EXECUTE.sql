-- EXECUTE THIS IN YOUR SUPABASE SQL EDITOR
-- 011_final_fix.sql - Complete fix for print job creation

-- Step 1: Fix the audit trigger timing
DROP TRIGGER IF EXISTS print_jobs_audit_trigger ON print_jobs;

CREATE OR REPLACE FUNCTION print_jobs_audit_trigger() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO print_jobs_audit (
      print_job_id, user_id, kiosk_id, action, created_at
    ) VALUES (
      NEW.id, NEW.user_id, NEW.kiosk_id, 'CREATED', NOW()
    );
    RETURN NEW;
  END IF;
  
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status != NEW.status THEN
      INSERT INTO print_jobs_audit (
        print_job_id, user_id, kiosk_id, action, old_status, new_status, created_at
      ) VALUES (
        NEW.id, NEW.user_id, NEW.kiosk_id, 'STATUS_CHANGE', OLD.status, NEW.status, NOW()
      );
    END IF;
    RETURN NEW;
  END IF;
  
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create AFTER INSERT trigger (not BEFORE)
CREATE TRIGGER print_jobs_audit_trigger
  AFTER INSERT OR UPDATE ON print_jobs
  FOR EACH ROW EXECUTE FUNCTION print_jobs_audit_trigger();

-- Step 2: Grant comprehensive permissions
GRANT SELECT, INSERT, UPDATE ON print_jobs TO anon;
GRANT SELECT, INSERT, UPDATE ON print_jobs TO authenticated;
GRANT USAGE ON SEQUENCE print_jobs_id_seq TO anon;
GRANT USAGE ON SEQUENCE print_jobs_id_seq TO authenticated;

GRANT SELECT, INSERT ON print_jobs_audit TO anon;
GRANT SELECT, INSERT ON print_jobs_audit TO authenticated;
GRANT USAGE ON SEQUENCE print_jobs_audit_id_seq TO anon;
GRANT USAGE ON SEQUENCE print_jobs_audit_id_seq TO authenticated;

-- Step 3: Create bulletproof function with duplicate prevention
-- First drop existing function to avoid parameter name conflicts
DROP FUNCTION IF EXISTS create_print_job_bulletproof(TEXT, TEXT, INTEGER, TEXT);

CREATE OR REPLACE FUNCTION create_print_job_bulletproof(
  p_user_id TEXT,
  p_username TEXT,
  p_kiosk_id TEXT,  -- Changed to TEXT to match database column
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
  
  -- Validate kiosk_id format (accept KIOSK_001 format or simple numbers)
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
  -- Also check if there are any pending jobs regardless of time
  SELECT id INTO existing_job_id
  FROM print_jobs
  WHERE user_id = user_id_int
    AND kiosk_id = p_kiosk_id  -- Keep as text for comparison
    AND status IN ('pending', 'processing')
    AND (
      created_at > NOW() - INTERVAL '30 minutes'
      OR status = 'pending'  -- Any pending job blocks new creation
    )
  LIMIT 1;
  
  IF existing_job_id IS NOT NULL THEN
    RAISE EXCEPTION 'Duplicate print job detected. Existing job ID: %. Please wait for current job to complete or contact support.', existing_job_id;
  END IF;
  
  -- Clean up any old completed or failed jobs for this user (older than 1 hour)
  DELETE FROM print_jobs 
  WHERE user_id = user_id_int 
    AND kiosk_id = p_kiosk_id
    AND status IN ('completed', 'failed', 'cancelled')
    AND created_at < NOW() - INTERVAL '1 hour';
  
  -- Insert the print job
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
    p_kiosk_id,  -- Keep as text for insertion
    parsed_orders,
    'pending',
    NOW(),
    NOW()
  ) RETURNING id INTO new_job_id;
  
  RETURN new_job_id;
  
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Failed to create print job: %', SQLERRM;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION create_print_job_bulletproof(TEXT, TEXT, TEXT, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION create_print_job_bulletproof(TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- Step 4: Create completion function
CREATE OR REPLACE FUNCTION mark_print_job_completed(
  job_id INTEGER,
  completion_message TEXT DEFAULT 'Printed successfully'
) RETURNS BOOLEAN AS $$
BEGIN
  UPDATE print_jobs 
  SET 
    status = 'completed',
    updated_at = NOW(),
    error_message = completion_message
  WHERE id = job_id
    AND status IN ('pending', 'processing');
  
  RETURN FOUND;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error marking print job % as completed: %', job_id, SQLERRM;
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION mark_print_job_completed(INTEGER, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION mark_print_job_completed(INTEGER, TEXT) TO authenticated;

-- Step 5: Create order update function
CREATE OR REPLACE FUNCTION update_orders_after_printing(
  p_orders_data JSONB
) RETURNS INTEGER AS $$
DECLARE
  updated_count INTEGER := 0;
  order_item JSONB;
  order_id_val INTEGER;
BEGIN
  FOR order_item IN SELECT * FROM jsonb_array_elements(p_orders_data)
  LOOP
    BEGIN
      order_id_val := (order_item->>'order_id')::INTEGER;
    EXCEPTION
      WHEN OTHERS THEN
        CONTINUE;
    END;
    
    UPDATE order_table 
    SET 
      order_status = 'COMPLETED',
      updated_at = NOW()
    WHERE order_id = order_id_val
      AND order_status = 'PENDING'
      AND payment_status = 'success'
      AND COD = false;
    
    IF FOUND THEN
      updated_count := updated_count + 1;
    END IF;
  END LOOP;
  
  RETURN updated_count;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Error updating orders after printing: %', SQLERRM;
    RETURN 0;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION update_orders_after_printing(JSONB) TO anon;
GRANT EXECUTE ON FUNCTION update_orders_after_printing(JSONB) TO authenticated;

-- Step 6: Test function with proper kiosk setup
CREATE OR REPLACE FUNCTION test_print_system() RETURNS TABLE(
  test_name TEXT,
  success BOOLEAN,
  message TEXT
) AS $$
DECLARE
  test_job_id INTEGER;
  real_user_id INTEGER;
  real_username TEXT;
  valid_kiosk_id TEXT;
  kiosk_exists BOOLEAN := FALSE;
BEGIN
  -- First, get a real user from the database to avoid foreign key constraint
  BEGIN
    SELECT user_id, username INTO real_user_id, real_username
    FROM user_table 
    WHERE user_id IS NOT NULL 
    LIMIT 1;
    
    IF real_user_id IS NULL THEN
      RETURN QUERY SELECT 'no_users'::TEXT, FALSE, 'No users found in user_table to test with'::TEXT;
      RETURN;
    END IF;
    
    RETURN QUERY SELECT 'found_user'::TEXT, TRUE, ('Using user: ' || real_username || ' (ID: ' || real_user_id::TEXT || ')')::TEXT;
    
  EXCEPTION
    WHEN OTHERS THEN
      RETURN QUERY SELECT 'user_lookup_error'::TEXT, FALSE, SQLERRM::TEXT;
      RETURN;
  END;
  
  -- Check if any kiosks exist, if not create test kiosks
  BEGIN
    SELECT EXISTS(SELECT 1 FROM kiosk_machines LIMIT 1) INTO kiosk_exists;
    
    IF NOT kiosk_exists THEN
      -- Create test kiosk machines for the 6 kiosks
      INSERT INTO kiosk_machines (kiosk_id, kiosk_name, location, is_active) VALUES
        ('KIOSK_001', 'Kiosk Machine 1', 'Location 1', true),
        ('KIOSK_002', 'Kiosk Machine 2', 'Location 2', true),
        ('KIOSK_003', 'Kiosk Machine 3', 'Location 3', true),
        ('KIOSK_004', 'Kiosk Machine 4', 'Location 4', true),
        ('KIOSK_005', 'Kiosk Machine 5', 'Location 5', true),
        ('KIOSK_006', 'Kiosk Machine 6', 'Location 6', true);
        
      RETURN QUERY SELECT 'created_kiosks'::TEXT, TRUE, 'Created 6 test kiosk machines'::TEXT;
    END IF;
    
    -- Get a valid kiosk_id
    SELECT kiosk_id INTO valid_kiosk_id
    FROM kiosk_machines 
    WHERE is_active = true 
    LIMIT 1;
    
    IF valid_kiosk_id IS NULL THEN
      RETURN QUERY SELECT 'no_active_kiosk'::TEXT, FALSE, 'No active kiosk machines found'::TEXT;
      RETURN;
    END IF;
    
    RETURN QUERY SELECT 'found_kiosk'::TEXT, TRUE, ('Using kiosk_id: ' || valid_kiosk_id)::TEXT;
    
  EXCEPTION
    WHEN OTHERS THEN
      RETURN QUERY SELECT 'kiosk_setup_error'::TEXT, FALSE, SQLERRM::TEXT;
      RETURN;
  END;
  
  -- Test creating print job with real user and valid kiosk
  BEGIN
    SELECT create_print_job_bulletproof(
      real_user_id::TEXT,  -- Use real user_id
      real_username,       -- Use real username
      valid_kiosk_id,      -- Use valid kiosk_id from kiosk_machines table
      '[{"order_id": "test_999", "payment_status": "success", "order_status": "COMPLETED"}]'
    ) INTO test_job_id;
    
    RETURN QUERY SELECT 'create_job'::TEXT, TRUE, ('Job created: ' || test_job_id::TEXT)::TEXT;
    
    -- Verify the job exists in database
    IF EXISTS(SELECT 1 FROM print_jobs WHERE id = test_job_id) THEN
      RETURN QUERY SELECT 'verify_job'::TEXT, TRUE, 'Print job verified in database'::TEXT;
    ELSE
      RETURN QUERY SELECT 'verify_job'::TEXT, FALSE, 'Print job not found in database after creation'::TEXT;
    END IF;
    
    -- Clean up test data (delete audit records first, then print job)
    DELETE FROM print_jobs_audit WHERE print_job_id = test_job_id;
    DELETE FROM print_jobs WHERE id = test_job_id;
    
    RETURN QUERY SELECT 'cleanup'::TEXT, TRUE, 'Test data cleaned'::TEXT;
    
  EXCEPTION
    WHEN OTHERS THEN
      RETURN QUERY SELECT 'create_error'::TEXT, FALSE, SQLERRM::TEXT;
  END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Run the test
SELECT * FROM test_print_system();