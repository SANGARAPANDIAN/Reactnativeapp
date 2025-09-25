-- SQL script to fix database table defaults for proper timestamp handling
-- Run this on your PostgreSQL database to ensure timestamps are set automatically

-- Fix order_table to have proper timestamp defaults
ALTER TABLE order_table 
ALTER COLUMN created_at SET DEFAULT NOW();

-- Fix bill_table to have proper timestamp defaults  
ALTER TABLE bill_table 
ALTER COLUMN date_time SET DEFAULT NOW();

-- Fix user_table to have proper timestamp defaults
ALTER TABLE user_table 
ALTER COLUMN created_at SET DEFAULT NOW(),
ALTER COLUMN updated_at SET DEFAULT NOW();

-- Fix dishes table to have proper timestamp defaults
ALTER TABLE dishes 
ALTER COLUMN created_at SET DEFAULT NOW(),
ALTER COLUMN updated_at SET DEFAULT NOW();

-- Fix print_jobs table to have proper timestamp defaults
ALTER TABLE print_jobs 
ALTER COLUMN created_at SET DEFAULT NOW();

-- Fix order_items table to have proper timestamp defaults (if it has timestamp columns)
-- ALTER TABLE order_items 
-- ALTER COLUMN created_at SET DEFAULT NOW();

-- Create a function to automatically update updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Create triggers to automatically update updated_at column
DROP TRIGGER IF EXISTS update_user_table_updated_at ON user_table;
CREATE TRIGGER update_user_table_updated_at 
    BEFORE UPDATE ON user_table 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_dishes_updated_at ON dishes;
CREATE TRIGGER update_dishes_updated_at 
    BEFORE UPDATE ON dishes 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Verify the changes
SELECT 
    table_name,
    column_name,
    column_default,
    data_type
FROM information_schema.columns 
WHERE table_name IN ('order_table', 'bill_table', 'user_table', 'dishes', 'print_jobs')
    AND column_name LIKE '%_at' OR column_name = 'date_time'
ORDER BY table_name, column_name;

-- Show sample of recent records to verify timestamps are working
SELECT 'order_table' as table_name, order_id, created_at FROM order_table ORDER BY order_id DESC LIMIT 3;
SELECT 'bill_table' as table_name, bill_id, date_time FROM bill_table ORDER BY bill_id DESC LIMIT 3;
SELECT 'user_table' as table_name, user_id, created_at, updated_at FROM user_table ORDER BY user_id DESC LIMIT 3;
