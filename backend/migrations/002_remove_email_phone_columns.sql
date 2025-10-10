-- Database Migration: Remove unused email and phone columns from user_table
-- Run this script in your Supabase SQL editor AFTER updating the application code
-- Date: September 29, 2025
-- Purpose: Clean up unused columns to optimize database performance

-- IMPORTANT: 
-- 1. Make sure you have deployed the updated application code first
-- 2. Test that COD and UPI payments work correctly before running this
-- 3. Create a backup of your database before running this migration

-- Check current schema (for verification)
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'user_table' 
AND column_name IN ('email', 'phone')
ORDER BY column_name;

-- Step 1: Create a backup table (optional but recommended)
-- Uncomment the lines below if you want to keep a backup
/*
CREATE TABLE user_table_backup_20250929 AS 
SELECT * FROM user_table;

-- Add comment to backup table
COMMENT ON TABLE user_table_backup_20250929 IS 'Backup of user_table before removing email/phone columns on 2025-09-29';
*/

-- Step 2: Check if any data exists in email/phone columns (should be mostly NULL)
SELECT 
  COUNT(*) as total_users,
  COUNT(email) as users_with_email,
  COUNT(phone) as users_with_phone,
  COUNT(*) - COUNT(email) as users_without_email,
  COUNT(*) - COUNT(phone) as users_without_phone
FROM user_table;

-- Step 3: Show sample data to verify columns are mostly empty
SELECT user_id, username, email, phone 
FROM user_table 
WHERE email IS NOT NULL OR phone IS NOT NULL
LIMIT 10;

-- Step 4: Remove the unused columns
-- Run these one by one and verify each step

-- Remove email column
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'user_table' AND column_name = 'email'
  ) THEN
    ALTER TABLE user_table DROP COLUMN email;
    RAISE NOTICE 'Email column removed successfully from user_table';
  ELSE
    RAISE NOTICE 'Email column does not exist in user_table';
  END IF;
END $$;

-- Remove phone column  
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'user_table' AND column_name = 'phone'
  ) THEN
    ALTER TABLE user_table DROP COLUMN phone;
    RAISE NOTICE 'Phone column removed successfully from user_table';
  ELSE
    RAISE NOTICE 'Phone column does not exist in user_table';
  END IF;
END $$;

-- Step 5: Verify the columns are removed
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'user_table' 
ORDER BY column_name;

-- Step 6: Verify final table structure
\d user_table;

-- Expected final columns:
-- - user_id (primary key)
-- - username 
-- - password
-- - role
-- - user_type
-- - is_active
-- - created_at
-- - updated_at (if exists)

-- Step 7: Test a sample query to ensure everything works
SELECT user_id, username, role, user_type, is_active, created_at 
FROM user_table 
LIMIT 5;

-- Migration completed successfully!
-- The email and phone columns have been removed from user_table.
-- Your application should now work without any references to these columns.