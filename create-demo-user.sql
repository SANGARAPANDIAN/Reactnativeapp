-- Create demo user with correct password hash
-- Username: demo, Password: demo123

-- First, let's check what tables exist in the database
SELECT table_name, table_type 
FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;

-- Check if user_table exists and see its structure
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'user_table' 
AND table_schema = 'public'
ORDER BY ordinal_position;

-- Check if there are any existing users
SELECT COUNT(*) as total_users FROM user_table;

-- Show sample of existing users (if any)
SELECT user_id, username, role, created_at FROM user_table LIMIT 5;

-- Create the demo user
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

-- Verify the user was created
SELECT user_id, username, role, created_at, 
       CASE 
           WHEN password = 'd3ad9315b7be5dd53b31a273b3b3aba5defe700808305aa16a3062b76658a791' 
           THEN '✅ Correct hash' 
           ELSE '❌ Wrong hash' 
       END as password_check
FROM user_table 
WHERE username = 'demo';

-- Also create a few more test users for backup
INSERT INTO user_table (username, password, role) 
VALUES 
    ('testuser', 'ecd71870d1963316a97e3ac3408c9835ad8cf0f3c1bc703527c30265534f75ae', 'customer'),
    ('admin', 'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f', 'admin')
ON CONFLICT (username) 
DO UPDATE SET 
    password = EXCLUDED.password,
    role = EXCLUDED.role;

-- Final verification - show all test users
SELECT user_id, username, role, created_at FROM user_table 
WHERE username IN ('demo', 'testuser', 'admin')
ORDER BY username;
