-- SUPABASE-COMPATIBLE FIX: Work within Supabase's role constraints
-- This ensures mobile apps can access everything without modifying reserved roles

-- Step 1: Grant maximum permissions on specific tables (no role modification)
GRANT ALL PRIVILEGES ON TABLE print_jobs TO anon;
GRANT ALL PRIVILEGES ON TABLE print_jobs TO authenticated;
GRANT ALL PRIVILEGES ON TABLE print_jobs TO public;

GRANT ALL PRIVILEGES ON TABLE kiosk_machines TO anon;
GRANT ALL PRIVILEGES ON TABLE kiosk_machines TO authenticated;
GRANT ALL PRIVILEGES ON TABLE kiosk_machines TO public;

GRANT ALL PRIVILEGES ON TABLE user_table TO anon;
GRANT ALL PRIVILEGES ON TABLE user_table TO authenticated;
GRANT ALL PRIVILEGES ON TABLE user_table TO public;

-- Step 2: Grant sequence permissions
GRANT ALL PRIVILEGES ON SEQUENCE print_jobs_id_seq TO anon;
GRANT ALL PRIVILEGES ON SEQUENCE print_jobs_id_seq TO authenticated;
GRANT ALL PRIVILEGES ON SEQUENCE print_jobs_id_seq TO public;

-- Step 3: Create the simplest possible function with SECURITY DEFINER
CREATE OR REPLACE FUNCTION mobile_app_insert_print_job(
  p_user_id INTEGER,
  p_username TEXT,
  p_kiosk_id TEXT,
  p_orders_data JSONB
) RETURNS JSONB AS $$
DECLARE
  new_job_id BIGINT;
BEGIN
  -- Direct insert with maximum simplicity
  INSERT INTO print_jobs (user_id, username, kiosk_id, orders_data, status, created_at)
  VALUES (p_user_id, p_username, p_kiosk_id, p_orders_data, 'pending', CURRENT_TIMESTAMP)
  RETURNING id INTO new_job_id;
  
  RETURN jsonb_build_object(
    'success', true,
    'job_id', new_job_id,
    'message', 'Print job created successfully'
  );
  
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object(
    'success', false,
    'error', SQLERRM,
    'sqlstate', SQLSTATE,
    'detail', 'Failed to insert print job'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions to all roles
GRANT EXECUTE ON FUNCTION mobile_app_insert_print_job(INTEGER, TEXT, TEXT, JSONB) TO anon;
GRANT EXECUTE ON FUNCTION mobile_app_insert_print_job(INTEGER, TEXT, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION mobile_app_insert_print_job(INTEGER, TEXT, TEXT, JSONB) TO public;

-- Step 4: Create an ultra-simple direct function
CREATE OR REPLACE FUNCTION direct_print_job_insert(
  p_user_id INTEGER,
  p_username TEXT,
  p_kiosk_id TEXT
) RETURNS BIGINT AS $$
DECLARE
  new_job_id BIGINT;
BEGIN
  INSERT INTO print_jobs (user_id, username, kiosk_id, orders_data, status, created_at)
  VALUES (p_user_id, p_username, p_kiosk_id, '[]'::jsonb, 'pending', NOW())
  RETURNING id INTO new_job_id;
  
  RETURN new_job_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION direct_print_job_insert(INTEGER, TEXT, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION direct_print_job_insert(INTEGER, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION direct_print_job_insert(INTEGER, TEXT, TEXT) TO public;

-- Step 5: Create a test function
CREATE OR REPLACE FUNCTION test_print_job_access()
RETURNS TEXT AS $$
DECLARE
  test_id BIGINT;
  result_msg TEXT;
BEGIN
  -- Test mobile_app_insert_print_job function
  BEGIN
    SELECT (mobile_app_insert_print_job(999, 'test_mobile', 'TEST_KIOSK', '[]'::jsonb)->>'job_id')::BIGINT INTO test_id;
    DELETE FROM print_jobs WHERE id = test_id;
    result_msg := 'SUCCESS: mobile_app_insert_print_job works. Job ID: ' || test_id;
  EXCEPTION WHEN OTHERS THEN
    result_msg := 'mobile_app_insert_print_job FAILED: ' || SQLERRM;
  END;
  
  -- Test direct_print_job_insert function
  BEGIN
    SELECT direct_print_job_insert(998, 'test_direct', 'TEST_DIRECT') INTO test_id;
    DELETE FROM print_jobs WHERE id = test_id;
    result_msg := result_msg || ' | direct_print_job_insert works. Job ID: ' || test_id;
  EXCEPTION WHEN OTHERS THEN
    result_msg := result_msg || ' | direct_print_job_insert FAILED: ' || SQLERRM;
  END;
  
  RETURN result_msg;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION test_print_job_access() TO anon;
GRANT EXECUTE ON FUNCTION test_print_job_access() TO authenticated;
GRANT EXECUTE ON FUNCTION test_print_job_access() TO public;

-- Step 6: Test immediately
SELECT 'Testing functions...' as status;
SELECT test_print_job_access() as test_result;

-- Step 7: Check permissions
SELECT 
  'Checking anon permissions on print_jobs' as info,
  has_table_privilege('anon', 'print_jobs', 'SELECT') as can_select,
  has_table_privilege('anon', 'print_jobs', 'INSERT') as can_insert,
  has_table_privilege('anon', 'print_jobs', 'UPDATE') as can_update,
  has_table_privilege('anon', 'print_jobs', 'DELETE') as can_delete;

-- Step 8: Show all available functions for mobile app
SELECT 
  proname as function_name,
  pg_get_function_identity_arguments(oid) as parameters
FROM pg_proc 
WHERE proname IN ('mobile_app_insert_print_job', 'direct_print_job_insert', 'test_print_job_access')
ORDER BY proname;

SELECT 'SUPABASE-COMPATIBLE FIX COMPLETED - Mobile app should now work!' as final_status;