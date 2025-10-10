-- 011_final_fix.sql
-- COMPLETE FIX: Resolve all audit trigger and print job creation issues

-- First, fix the audit trigger by changing it from BEFORE to AFTER INSERT
-- This ensures the print job ID is available when creating audit records
DROP TRIGGER IF EXISTS print_jobs_audit_trigger ON print_jobs;

-- Recreate the audit trigger function with proper timing
CREATE OR REPLACE FUNCTION print_jobs_audit_trigger() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Log the print job creation (id is now available since this is AFTER INSERT)
    INSERT INTO print_jobs_audit (
      print_job_id, user_id, kiosk_id, action, created_at
    ) VALUES (
      NEW.id, NEW.user_id, NEW.kiosk_id, 'CREATED', NOW()
    );
    
    RETURN NEW;
  END IF;
  
  IF TG_OP = 'UPDATE' THEN
    -- Log status changes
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

-- Create the trigger as AFTER INSERT to avoid ID conflicts
CREATE TRIGGER print_jobs_audit_trigger
  AFTER INSERT OR UPDATE ON print_jobs
  FOR EACH ROW EXECUTE FUNCTION print_jobs_audit_trigger();

-- Grant comprehensive permissions
GRANT SELECT, INSERT, UPDATE ON print_jobs TO anon;
GRANT SELECT, INSERT, UPDATE ON print_jobs TO authenticated;
GRANT USAGE ON SEQUENCE print_jobs_id_seq TO anon;
GRANT USAGE ON SEQUENCE print_jobs_id_seq TO authenticated;

GRANT SELECT, INSERT ON print_jobs_audit TO anon;
GRANT SELECT, INSERT ON print_jobs_audit TO authenticated;
GRANT USAGE ON SEQUENCE print_jobs_audit_id_seq TO anon;
GRANT USAGE ON SEQUENCE print_jobs_audit_id_seq TO authenticated;

-- Create the bulletproof print job function
CREATE OR REPLACE FUNCTION create_print_job_bulletproof(
  user_id TEXT,
  username TEXT,
  kiosk_id INTEGER,
  orders_data TEXT
) RETURNS INTEGER AS $$
DECLARE
  new_job_id INTEGER;
  parsed_orders JSONB;
  existing_job_id INTEGER;
BEGIN
  -- Validate inputs
  IF user_id IS NULL OR LENGTH(TRIM(user_id)) = 0 THEN
    RAISE EXCEPTION 'User ID is required';
  END IF;
  
  IF username IS NULL OR LENGTH(TRIM(username)) = 0 THEN
    RAISE EXCEPTION 'Username is required';  
  END IF;
  
  IF kiosk_id IS NULL OR kiosk_id < 1 OR kiosk_id > 6 THEN
    RAISE EXCEPTION 'Invalid kiosk ID (must be 1-6)';
  END IF;
  
  -- Parse orders data safely
  BEGIN
    IF orders_data IS NULL OR LENGTH(TRIM(orders_data)) = 0 THEN
      parsed_orders := '[]'::JSONB;
    ELSE
      parsed_orders := orders_data::JSONB;
    END IF;
  EXCEPTION
    WHEN OTHERS THEN
      parsed_orders := '[]'::JSONB;
  END;
  
  -- Check for existing print job for this user and kiosk in the last 5 minutes
  -- This prevents duplicate print jobs from being created
  SELECT id INTO existing_job_id
  FROM print_jobs
  WHERE print_jobs.user_id = create_print_job_bulletproof.user_id
    AND print_jobs.kiosk_id = create_print_job_bulletproof.kiosk_id
    AND status IN ('pending', 'processing')
    AND created_at > NOW() - INTERVAL '5 minutes'
  LIMIT 1;
  
  IF existing_job_id IS NOT NULL THEN
    -- Return existing job ID instead of creating duplicate
    RAISE NOTICE 'Duplicate print job prevented. Returning existing job ID: %', existing_job_id;
    RETURN existing_job_id;
  END IF;
  
  -- Insert the print job (audit trigger will handle audit record)
  INSERT INTO print_jobs (
    user_id,
    username,
    kiosk_id,
    orders_data,
    status,
    created_at,
    updated_at
  ) VALUES (
    user_id,
    username,
    kiosk_id,
    parsed_orders,
    'pending',
    NOW(),
    NOW()
  ) RETURNING id INTO new_job_id;
  
  -- Return the job ID
  RETURN new_job_id;
  
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Failed to create print job: %', SQLERRM;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION create_print_job_bulletproof(TEXT, TEXT, INTEGER, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION create_print_job_bulletproof(TEXT, TEXT, INTEGER, TEXT) TO authenticated;

-- Create function to mark print job as completed after printing
CREATE OR REPLACE FUNCTION mark_print_job_completed(
  job_id INTEGER,
  completion_message TEXT DEFAULT 'Printed successfully'
) RETURNS BOOLEAN AS $$
BEGIN
  -- Update the print job status to completed
  UPDATE print_jobs 
  SET 
    status = 'completed',
    updated_at = NOW(),
    error_message = completion_message
  WHERE id = job_id
    AND status IN ('pending', 'processing');
  
  -- Return true if a row was updated
  RETURN FOUND;
EXCEPTION
  WHEN OTHERS THEN
    -- Log error but don't fail
    RAISE NOTICE 'Error marking print job % as completed: %', job_id, SQLERRM;
    RETURN FALSE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION mark_print_job_completed(INTEGER, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION mark_print_job_completed(INTEGER, TEXT) TO authenticated;

-- Create function to update order status after printing
CREATE OR REPLACE FUNCTION update_orders_after_printing(
  p_orders_data JSONB
) RETURNS INTEGER AS $$
DECLARE
  updated_count INTEGER := 0;
  order_item JSONB;
  order_id_val INTEGER;
BEGIN
  -- Loop through each order and update its status if it's PENDING
  FOR order_item IN SELECT * FROM jsonb_array_elements(p_orders_data)
  LOOP
    -- Extract order_id safely
    BEGIN
      order_id_val := (order_item->>'order_id')::INTEGER;
    EXCEPTION
      WHEN OTHERS THEN
        CONTINUE; -- Skip invalid order IDs
    END;
    
    -- Update PENDING orders to COMPLETED after printing
    UPDATE order_table 
    SET 
      order_status = 'COMPLETED',
      updated_at = NOW()
    WHERE order_id = order_id_val
      AND order_status = 'PENDING'
      AND payment_status = 'success'
      AND COD = false;
    
    -- Count successful updates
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

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION update_orders_after_printing(JSONB) TO anon;
GRANT EXECUTE ON FUNCTION update_orders_after_printing(JSONB) TO authenticated;

-- Create a test function to verify everything works
CREATE OR REPLACE FUNCTION test_print_job_system() RETURNS TABLE(
  test_name TEXT,
  success BOOLEAN,
  message TEXT,
  job_id INTEGER
) AS $$
DECLARE
  test_job_id INTEGER;
  audit_count INTEGER;
BEGIN
  -- Test 1: Create a test print job
  BEGIN
    SELECT create_print_job_bulletproof(
      'test_user_' || EXTRACT(EPOCH FROM NOW())::TEXT,
      'Test User',
      1,
      '[{"order_id": "test_order", "user_id": "test_user", "order_status": "COMPLETED"}]'
    ) INTO test_job_id;
    
    RETURN QUERY SELECT 
      'create_print_job'::TEXT,
      TRUE,
      'Print job created successfully'::TEXT,
      test_job_id;
      
  EXCEPTION
    WHEN OTHERS THEN
      RETURN QUERY SELECT 
        'create_print_job'::TEXT,
        FALSE,
        ('Failed: ' || SQLERRM)::TEXT,
        0;
      RETURN;
  END;
  
  -- Test 2: Check if audit record was created
  BEGIN
    SELECT COUNT(*) INTO audit_count
    FROM print_jobs_audit 
    WHERE print_job_id = test_job_id;
    
    RETURN QUERY SELECT 
      'audit_record'::TEXT,
      (audit_count > 0),
      ('Audit records found: ' || audit_count::TEXT)::TEXT,
      test_job_id;
      
  EXCEPTION
    WHEN OTHERS THEN
      RETURN QUERY SELECT 
        'audit_record'::TEXT,
        FALSE,
        ('Audit check failed: ' || SQLERRM)::TEXT,
        test_job_id;
  END;
  
  -- Test 3: Clean up test data
  BEGIN
    DELETE FROM print_jobs WHERE id = test_job_id;
    DELETE FROM print_jobs_audit WHERE print_job_id = test_job_id;
    
    RETURN QUERY SELECT 
      'cleanup'::TEXT,
      TRUE,
      'Test data cleaned up successfully'::TEXT,
      test_job_id;
      
  EXCEPTION
    WHEN OTHERS THEN
      RETURN QUERY SELECT 
        'cleanup'::TEXT,
        FALSE,
        ('Cleanup failed: ' || SQLERRM)::TEXT,
        test_job_id;
  END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission on test function
GRANT EXECUTE ON FUNCTION test_print_job_system() TO anon;
GRANT EXECUTE ON FUNCTION test_print_job_system() TO authenticated;

-- Create a permissions diagnostic function
CREATE OR REPLACE FUNCTION check_print_job_permissions() RETURNS TABLE(
  role_name TEXT,
  table_name TEXT,
  permission TEXT,
  granted BOOLEAN
) AS $$
BEGIN
  -- Check anon permissions
  RETURN QUERY SELECT 
    'anon'::TEXT,
    'print_jobs'::TEXT,
    'SELECT'::TEXT,
    has_table_privilege('anon', 'print_jobs', 'SELECT');
    
  RETURN QUERY SELECT 
    'anon'::TEXT,
    'print_jobs'::TEXT,
    'INSERT'::TEXT,
    has_table_privilege('anon', 'print_jobs', 'INSERT');
    
  RETURN QUERY SELECT 
    'anon'::TEXT,
    'print_jobs_audit'::TEXT,
    'INSERT'::TEXT,
    has_table_privilege('anon', 'print_jobs_audit', 'INSERT');
    
  -- Check authenticated permissions
  RETURN QUERY SELECT 
    'authenticated'::TEXT,
    'print_jobs'::TEXT,
    'SELECT'::TEXT,
    has_table_privilege('authenticated', 'print_jobs', 'SELECT');
    
  RETURN QUERY SELECT 
    'authenticated'::TEXT,
    'print_jobs'::TEXT,
    'INSERT'::TEXT,
    has_table_privilege('authenticated', 'print_jobs', 'INSERT');
    
  RETURN QUERY SELECT 
    'authenticated'::TEXT,
    'print_jobs_audit'::TEXT,
    'INSERT'::TEXT,
    has_table_privilege('authenticated', 'print_jobs_audit', 'INSERT');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission on diagnostic function
GRANT EXECUTE ON FUNCTION check_print_job_permissions() TO anon;
GRANT EXECUTE ON FUNCTION check_print_job_permissions() TO authenticated;