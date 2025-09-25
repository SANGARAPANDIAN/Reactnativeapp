-- Database Schema Setup and Check for Authentication System
-- Run this FIRST to set up the database and check the current structure

-- 1. Create user_table if it doesn't exist
CREATE TABLE IF NOT EXISTS user_table (
    user_id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'customer' CHECK (role IN ('customer', 'staff', 'admin')),
    user_type INTEGER DEFAULT NULL CHECK (user_type IN (1, 2, 3)),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Add user_type column if it doesn't exist (for existing tables)
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'user_table' AND column_name = 'user_type') THEN
        ALTER TABLE user_table ADD COLUMN user_type INTEGER DEFAULT NULL CHECK (user_type IN (1, 2, 3));
        
        -- Add comment to explain user_type values
        COMMENT ON COLUMN user_table.user_type IS '1 = Day Scholar, 2 = Boys Hosteller, 3 = Girls Hosteller';
    END IF;
END $$;

-- 2. Enable Row Level Security (RLS)
ALTER TABLE user_table ENABLE ROW LEVEL SECURITY;

-- 3. Create policies for user_table access
DROP POLICY IF EXISTS "Allow anonymous read for login" ON user_table;
CREATE POLICY "Allow anonymous read for login" 
ON user_table FOR SELECT 
TO anon 
USING (true);

DROP POLICY IF EXISTS "Allow anonymous insert for signup" ON user_table;
CREATE POLICY "Allow anonymous insert for signup" 
ON user_table FOR INSERT 
TO anon 
WITH CHECK (true);

DROP POLICY IF EXISTS "Allow authenticated read access" ON user_table;
CREATE POLICY "Allow authenticated read access" 
ON user_table FOR SELECT 
TO authenticated 
USING (true);

-- 4. Check table structure
SELECT column_name, data_type, character_maximum_length, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'user_table' 
AND table_schema = 'public'
ORDER BY ordinal_position;

-- 5. Check existing users
SELECT COUNT(*) as total_users FROM user_table;

-- 6. Show sample of existing users (without passwords for security)
SELECT user_id, username, role, created_at 
FROM user_table 
ORDER BY created_at DESC
LIMIT 10;

-- 7. Create demo user if it doesn't exist
INSERT INTO user_table (username, password, role) 
VALUES (
    'demo', 
    'd3ad9315b7be5dd53b31a273b3b3aba5defe700808305aa16a3062b76658a791', 
    'customer'
) 
ON CONFLICT (username) 
DO UPDATE SET 
    password = EXCLUDED.password,
    role = EXCLUDED.role;

-- 8. Verify demo user was created/updated
SELECT user_id, username, role, created_at,
       CASE 
           WHEN password = 'd3ad9315b7be5dd53b31a273b3b3aba5defe700808305aa16a3062b76658a791' 
           THEN '✅ Correct hash for demo123' 
           ELSE '❌ Wrong hash' 
       END as password_check
FROM user_table 
WHERE username = 'demo';

-- 9. Final status check
SELECT 
    'Database Setup Complete' as status,
    (SELECT COUNT(*) FROM user_table) as total_users,
    (SELECT COUNT(*) FROM user_table WHERE username = 'demo') as demo_user_exists,
    CASE 
        WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_table' AND column_name = 'user_type') 
        THEN '✅ user_type column exists' 
        ELSE '❌ user_type column missing' 
    END as user_type_column_check;
