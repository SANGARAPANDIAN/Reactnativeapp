-- Set up Row Level Security (RLS) policies for user_table
-- Since we're using custom username/password auth, we'll use a simpler approach

-- Option 1: Disable RLS temporarily for testing (RECOMMENDED FOR DEVELOPMENT)
ALTER TABLE user_table DISABLE ROW LEVEL SECURITY;

-- Option 2: Enable RLS with permissive policies (if you want RLS enabled)
-- ALTER TABLE user_table ENABLE ROW LEVEL SECURITY;

-- Policy to allow all operations for now (since we handle auth in app layer)
-- CREATE POLICY "Allow all operations" ON user_table USING (true);

-- Grant necessary permissions to anon and authenticated roles
GRANT ALL ON user_table TO anon;
GRANT ALL ON user_table TO authenticated;

-- Grant usage on the user_id sequence (if it exists)
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
