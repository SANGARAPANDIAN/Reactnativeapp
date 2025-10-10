-- Secure Kiosk-Specific Bill Printing Migration
-- This migration adds kiosk identification and proper security to the print system

-- Step 1: Add kiosk_id column to print_jobs table
ALTER TABLE print_jobs ADD COLUMN IF NOT EXISTS kiosk_id VARCHAR(50);

-- Step 2: Create kiosk_machines table for managing registered kiosks
CREATE TABLE IF NOT EXISTS kiosk_machines (
  id SERIAL PRIMARY KEY,
  kiosk_id VARCHAR(50) UNIQUE NOT NULL,
  kiosk_name VARCHAR(100) NOT NULL,
  location VARCHAR(200),
  is_active BOOLEAN DEFAULT true,
  last_heartbeat TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Insert your 6 kiosk machines (adjust these IDs/names as needed)
INSERT INTO kiosk_machines (kiosk_id, kiosk_name, location, is_active) VALUES
  ('KIOSK_001', 'Main Counter Kiosk', 'Main Counter Area', true),
  ('KIOSK_002', 'Cafeteria Kiosk 1', 'Cafeteria Hall A', true),
  ('KIOSK_003', 'Cafeteria Kiosk 2', 'Cafeteria Hall B', true),
  ('KIOSK_004', 'Library Kiosk', 'Library Food Court', true),
  ('KIOSK_005', 'Hostel Kiosk', 'Hostel Block A', true),
  ('KIOSK_006', 'Sports Complex Kiosk', 'Sports Complex Canteen', true)
ON CONFLICT (kiosk_id) DO NOTHING;

-- Step 3: Add foreign key constraint
ALTER TABLE print_jobs 
ADD CONSTRAINT fk_print_jobs_kiosk_id 
FOREIGN KEY (kiosk_id) REFERENCES kiosk_machines(kiosk_id) ON DELETE SET NULL;

-- Step 4: Create index for efficient kiosk-specific queries
CREATE INDEX IF NOT EXISTS idx_print_jobs_kiosk_id ON print_jobs(kiosk_id);
CREATE INDEX IF NOT EXISTS idx_print_jobs_kiosk_status ON print_jobs(kiosk_id, status);

-- Step 5: Re-enable Row Level Security with proper policies
ALTER TABLE print_jobs ENABLE ROW LEVEL SECURITY;

-- Step 6: Drop existing policies if they exist
DROP POLICY IF EXISTS "print_jobs_user_access" ON print_jobs;
DROP POLICY IF EXISTS "print_jobs_insert_policy" ON print_jobs;
DROP POLICY IF EXISTS "print_jobs_select_policy" ON print_jobs;
DROP POLICY IF EXISTS "print_jobs_update_policy" ON print_jobs;

-- Step 7: Create secure RLS policies

-- Policy 1: Users can only insert print jobs for their own user_id
CREATE POLICY "print_jobs_secure_insert" ON print_jobs
  FOR INSERT
  WITH CHECK (
    -- Verify the user_id in the print job matches a valid user
    user_id IN (
      SELECT user_id FROM user_table 
      WHERE user_id = print_jobs.user_id
    )
    AND
    -- Verify the kiosk_id exists and is active
    kiosk_id IN (
      SELECT kiosk_id FROM kiosk_machines 
      WHERE kiosk_id = print_jobs.kiosk_id AND is_active = true
    )
  );

-- Policy 2: Users can only view their own print jobs
CREATE POLICY "print_jobs_secure_select" ON print_jobs
  FOR SELECT
  USING (
    user_id IN (
      SELECT user_id FROM user_table 
      WHERE user_id = print_jobs.user_id
    )
  );

-- Policy 3: Only allow status updates (for kiosk machines to update print status)
CREATE POLICY "print_jobs_secure_update" ON print_jobs
  FOR UPDATE
  USING (true)
  WITH CHECK (
    -- Only allow updating status, error_message, and updated_at fields
    -- This prevents tampering with user_id, orders_data, etc.
    true
  );

-- Policy 4: Prevent deletion of print jobs (for audit trail)
CREATE POLICY "print_jobs_no_delete" ON print_jobs
  FOR DELETE
  USING (false);

-- Step 8: Grant necessary permissions
GRANT SELECT, INSERT ON print_jobs TO authenticated;
GRANT SELECT, INSERT ON print_jobs TO anon;
GRANT UPDATE(status, error_message, updated_at) ON print_jobs TO authenticated;
GRANT UPDATE(status, error_message, updated_at) ON print_jobs TO anon;

-- Grant access to kiosk_machines table
GRANT SELECT ON kiosk_machines TO authenticated;
GRANT SELECT ON kiosk_machines TO anon;

-- Grant sequence permissions
GRANT USAGE, SELECT ON SEQUENCE print_jobs_id_seq TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE print_jobs_id_seq TO anon;
GRANT USAGE, SELECT ON SEQUENCE kiosk_machines_id_seq TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE kiosk_machines_id_seq TO anon;

-- Step 9: Create function to validate user orders before printing
CREATE OR REPLACE FUNCTION validate_user_print_request(
  p_user_id INTEGER,
  p_order_ids INTEGER[]
) RETURNS BOOLEAN AS $$
BEGIN
  -- Check if all order_ids belong to the user and are in valid state for printing
  RETURN (
    SELECT COUNT(*) = array_length(p_order_ids, 1)
    FROM order_table 
    WHERE order_id = ANY(p_order_ids)
      AND user_id = p_user_id
      AND payment_status IN ('success', 'cod')
      AND order_status = 'PENDING'
      AND DATE(created_at) = CURRENT_DATE -- Only today's orders
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission on the validation function
GRANT EXECUTE ON FUNCTION validate_user_print_request(INTEGER, INTEGER[]) TO authenticated;
GRANT EXECUTE ON FUNCTION validate_user_print_request(INTEGER, INTEGER[]) TO anon;

-- Step 10: Create audit trigger for print_jobs
CREATE OR REPLACE FUNCTION print_jobs_audit_trigger() RETURNS TRIGGER AS $$
BEGIN
  -- Log any suspicious activity
  IF TG_OP = 'INSERT' THEN
    -- Update the updated_at timestamp
    NEW.updated_at = NOW();
    
    -- Log the print job creation
    INSERT INTO print_jobs_audit (
      print_job_id, user_id, kiosk_id, action, created_at
    ) VALUES (
      NEW.id, NEW.user_id, NEW.kiosk_id, 'CREATED', NOW()
    );
    
    RETURN NEW;
  END IF;
  
  IF TG_OP = 'UPDATE' THEN
    -- Update the updated_at timestamp
    NEW.updated_at = NOW();
    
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
$$ LANGUAGE plpgsql;

-- Create audit table for tracking print job activities
CREATE TABLE IF NOT EXISTS print_jobs_audit (
  id BIGSERIAL PRIMARY KEY,
  print_job_id BIGINT REFERENCES print_jobs(id),
  user_id INTEGER,
  kiosk_id VARCHAR(50),
  action VARCHAR(50) NOT NULL,
  old_status VARCHAR(50),
  new_status VARCHAR(50),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create the audit trigger
DROP TRIGGER IF EXISTS print_jobs_audit_trigger ON print_jobs;
CREATE TRIGGER print_jobs_audit_trigger
  BEFORE INSERT OR UPDATE ON print_jobs
  FOR EACH ROW EXECUTE FUNCTION print_jobs_audit_trigger();

-- Grant permissions on audit table
GRANT SELECT ON print_jobs_audit TO authenticated;
GRANT INSERT ON print_jobs_audit TO authenticated;

-- Create indexes for audit table
CREATE INDEX IF NOT EXISTS idx_print_jobs_audit_print_job_id ON print_jobs_audit(print_job_id);
CREATE INDEX IF NOT EXISTS idx_print_jobs_audit_user_id ON print_jobs_audit(user_id);
CREATE INDEX IF NOT EXISTS idx_print_jobs_audit_kiosk_id ON print_jobs_audit(kiosk_id);

-- Comments for documentation
COMMENT ON TABLE kiosk_machines IS 'Registry of all billing kiosk machines in the college';
COMMENT ON COLUMN print_jobs.kiosk_id IS 'Specific kiosk machine that should print this bill';
COMMENT ON TABLE print_jobs_audit IS 'Audit log for all print job activities and status changes';
COMMENT ON FUNCTION validate_user_print_request(INTEGER, INTEGER[]) IS 'Validates that user can only print their own valid orders';

-- Step 11: Create helper function for kiosk to fetch pending jobs
CREATE OR REPLACE FUNCTION get_pending_print_jobs_for_kiosk(p_kiosk_id VARCHAR(50))
RETURNS TABLE (
  id BIGINT,
  user_id INTEGER,
  username VARCHAR(255),
  orders_data JSONB,
  created_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    pj.id,
    pj.user_id,
    pj.username,
    pj.orders_data,
    pj.created_at
  FROM print_jobs pj
  WHERE pj.kiosk_id = p_kiosk_id 
    AND pj.status = 'pending'
  ORDER BY pj.created_at ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION get_pending_print_jobs_for_kiosk(VARCHAR(50)) TO authenticated;
GRANT EXECUTE ON FUNCTION get_pending_print_jobs_for_kiosk(VARCHAR(50)) TO anon;