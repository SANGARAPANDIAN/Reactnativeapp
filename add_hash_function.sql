-- Add this to your Supabase SQL Editor to create a hash function
-- that can be called from your React Native app

CREATE OR REPLACE FUNCTION get_sha256_hash(input_text TEXT)
RETURNS TEXT AS $$
BEGIN
    RETURN encode(sha256(input_text::bytea), 'hex');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant permissions for authenticated users
GRANT EXECUTE ON FUNCTION get_sha256_hash(TEXT) TO authenticated;

-- Test the function (optional - you can run this to verify)
-- SELECT get_sha256_hash('test_username');