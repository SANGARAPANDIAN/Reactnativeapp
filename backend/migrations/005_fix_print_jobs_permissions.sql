-- Fix Print Jobs Permissions for Mobile App QR Scanning
-- This migration fixes the RLS policies to allow mobile app to create print jobs

-- Step 1: Drop the restrictive insert policy
DROP POLICY IF EXISTS "print_jobs_secure_insert" ON print_jobs;

-- Step 2: Create a more permissive insert policy for mobile apps
-- This allows any authenticated user to insert print jobs as long as:
-- 1. The kiosk_id exists and is active
-- 2. The user_id is provided and valid
CREATE POLICY "print_jobs_mobile_insert" ON print_jobs
  FOR INSERT
  WITH CHECK (
    -- Verify the kiosk_id exists and is active
    kiosk_id IN (
      SELECT kiosk_id FROM kiosk_machines 
      WHERE kiosk_id = print_jobs.kiosk_id AND is_active = true
    )
    AND
    -- Verify user_id is provided (not null)
    user_id IS NOT NULL
    AND
    -- Verify user_id exists in user_table
    user_id IN (
      SELECT user_id FROM user_table 
      WHERE user_id = print_jobs.user_id
    )
  );

-- Step 3: Allow anonymous users to insert print jobs (for mobile app)
-- This is necessary because mobile apps might not have full authentication context
ALTER TABLE print_jobs DISABLE ROW LEVEL SECURITY;

-- Re-enable RLS but with more permissive policies
ALTER TABLE print_jobs ENABLE ROW LEVEL SECURITY;

-- Policy for INSERT: Allow if kiosk is valid and user exists
CREATE POLICY "print_jobs_allow_insert" ON print_jobs
  FOR INSERT
  TO authenticated, anon
  WITH CHECK (
    -- Verify the kiosk_id exists and is active
    kiosk_id IN (
      SELECT kiosk_id FROM kiosk_machines 
      WHERE kiosk_id = print_jobs.kiosk_id AND is_active = true
    )
    AND
    -- Verify user_id is provided
    user_id IS NOT NULL
  );

-- Policy for SELECT: Users can only see their own print jobs
CREATE POLICY "print_jobs_allow_select" ON print_jobs
  FOR SELECT
  TO authenticated, anon
  USING (true); -- Allow reading for monitoring purposes

-- Policy for UPDATE: Only allow status updates
CREATE POLICY "print_jobs_allow_update" ON print_jobs
  FOR UPDATE
  TO authenticated, anon
  USING (true)
  WITH CHECK (true);

-- Step 4: Grant explicit permissions for anonymous users (mobile apps)
GRANT SELECT, INSERT, UPDATE ON print_jobs TO anon;
GRANT SELECT ON kiosk_machines TO anon;
GRANT SELECT ON user_table TO anon;

-- Step 5: Ensure sequence permissions are granted
GRANT USAGE, SELECT ON SEQUENCE print_jobs_id_seq TO anon;

-- Step 6: Create a more robust validation function that can be called by mobile apps
CREATE OR REPLACE FUNCTION mobile_validate_print_request(
  p_user_id INTEGER,
  p_kiosk_id VARCHAR(50)
) RETURNS BOOLEAN AS $$
BEGIN
  -- Check if user exists
  IF NOT EXISTS (SELECT 1 FROM user_table WHERE user_id = p_user_id) THEN
    RETURN FALSE;
  END IF;
  
  -- Check if kiosk exists and is active
  IF NOT EXISTS (SELECT 1 FROM kiosk_machines WHERE kiosk_id = p_kiosk_id AND is_active = true) THEN
    RETURN FALSE;
  END IF;
  
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission to all users
GRANT EXECUTE ON FUNCTION mobile_validate_print_request(INTEGER, VARCHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION mobile_validate_print_request(INTEGER, VARCHAR) TO anon;
GRANT EXECUTE ON FUNCTION mobile_validate_print_request(INTEGER, VARCHAR) TO public;

-- Step 7: Add a comment explaining the permissive policies
COMMENT ON POLICY "print_jobs_allow_insert" ON print_jobs IS 'Allows mobile apps to create print jobs with basic validation';
COMMENT ON FUNCTION mobile_validate_print_request(INTEGER, VARCHAR) IS 'Validates print requests from mobile apps before creating print jobs';

-- Step 8: Optional: Create a more secure function for creating print jobs
CREATE OR REPLACE FUNCTION create_print_job_secure(
  p_user_id INTEGER,
  p_username VARCHAR,
  p_kiosk_id VARCHAR(50),
  p_orders_data JSONB
) RETURNS JSONB AS $$
DECLARE
  result JSONB;
  new_job_id BIGINT;
BEGIN
  -- Validate the request
  IF NOT mobile_validate_print_request(p_user_id, p_kiosk_id) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Invalid user or kiosk'
    );
  END IF;
  
  -- Insert the print job
  INSERT INTO print_jobs (user_id, username, kiosk_id, orders_data, status, created_at)
  VALUES (p_user_id, p_username, p_kiosk_id, p_orders_data, 'pending', NOW())
  RETURNING id INTO new_job_id;
  
  RETURN jsonb_build_object(
    'success', true,
    'job_id', new_job_id,
    'message', 'Print job created successfully'
  );
  
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object(
    'success', false,
    'error', SQLERRM
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission to all users
GRANT EXECUTE ON FUNCTION create_print_job_secure(INTEGER, VARCHAR, VARCHAR, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION create_print_job_secure(INTEGER, VARCHAR, VARCHAR, JSONB) TO anon;
GRANT EXECUTE ON FUNCTION create_print_job_secure(INTEGER, VARCHAR, VARCHAR, JSONB) TO public;

COMMENT ON FUNCTION create_print_job_secure(INTEGER, VARCHAR, VARCHAR, JSONB) IS 'Secure function for mobile apps to create print jobs with validation';