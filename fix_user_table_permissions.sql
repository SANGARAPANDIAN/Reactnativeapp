-- Fix permissions for user_table
-- Run this in Supabase SQL Editor

-- First, check if the table exists
SELECT 
    schemaname,
    tablename,
    tableowner
FROM pg_tables 
WHERE tablename = 'user_table';

-- Grant all permissions to anon role (used by your app)
GRANT ALL PRIVILEGES ON TABLE user_table TO anon;
GRANT ALL PRIVILEGES ON TABLE user_table TO authenticated;

-- Also grant permissions on the sequence (for auto-increment user_id)
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO anon;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Make sure RLS is disabled
ALTER TABLE user_table DISABLE ROW LEVEL SECURITY;

-- Verify permissions were granted
SELECT 
    table_name,
    privilege_type,
    grantee
FROM information_schema.table_privileges 
WHERE table_name = 'user_table' 
  AND grantee IN ('anon', 'authenticated')
ORDER BY grantee, privilege_type;
