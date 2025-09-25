-- Quick fix for user_type column issue
-- Run this if you're getting "No user found with the provided ID" errors

-- 1. Add user_type column to existing user_table
ALTER TABLE user_table ADD COLUMN IF NOT EXISTS user_type INTEGER DEFAULT NULL;

-- 1b. Add updated_at column (required for user profile updates)
ALTER TABLE user_table ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- 2. Add constraint to ensure valid values
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints 
                   WHERE constraint_name = 'user_table_user_type_check' 
                   AND table_name = 'user_table') THEN
        ALTER TABLE user_table ADD CONSTRAINT user_table_user_type_check 
        CHECK (user_type IN (1, 2, 3));
    END IF;
END $$;

-- 3. Add comment to explain user_type values
COMMENT ON COLUMN user_table.user_type IS '1 = Day Scholar, 2 = Boys Hosteller, 3 = Girls Hosteller, NULL = Not Set';

-- 3b. Add comment for updated_at column
COMMENT ON COLUMN user_table.updated_at IS 'Timestamp when user profile was last updated';

-- 4. Update existing users to have user_type = NULL (optional)
UPDATE user_table SET user_type = NULL WHERE user_type IS NULL;

-- 5. Verify both columns were added
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'user_table' 
AND column_name IN ('user_type', 'updated_at')
ORDER BY column_name;

-- 6. Test update with demo user (set to Day Scholar)
UPDATE user_table SET user_type = 1 WHERE username = 'demo';

-- 7. Verify the update worked
SELECT user_id, username, user_type, 
       CASE 
           WHEN user_type = 1 THEN 'Day Scholar'
           WHEN user_type = 2 THEN 'Boys Hosteller'
           WHEN user_type = 3 THEN 'Girls Hosteller'
           ELSE 'Not Set'
       END as user_type_label
FROM user_table 
WHERE username = 'demo';

-- 8. Show all users with their types
SELECT user_id, username, role, user_type,
       CASE 
           WHEN user_type = 1 THEN 'Day Scholar'
           WHEN user_type = 2 THEN 'Boys Hosteller'
           WHEN user_type = 3 THEN 'Girls Hosteller'
           ELSE 'Not Set'
       END as user_type_label,
       created_at
FROM user_table 
ORDER BY created_at DESC;
