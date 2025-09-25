-- Create server time function for secure time-based features
-- This prevents students from manipulating device time to bypass COD restrictions

-- 1. Create function to get current server timestamp
CREATE OR REPLACE FUNCTION get_server_time()
RETURNS TIMESTAMP WITH TIME ZONE
LANGUAGE SQL
STABLE
AS $$
  SELECT NOW();
$$;

-- 2. Create function to check if COD is allowed based on server time
CREATE OR REPLACE FUNCTION is_cod_allowed(user_type_param INTEGER)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
AS $$
  SELECT 
    CASE 
      WHEN user_type_param = 3 AND EXTRACT(HOUR FROM NOW()) >= 17 AND EXTRACT(MINUTE FROM NOW()) >= 30 THEN TRUE
      WHEN user_type_param = 3 AND EXTRACT(HOUR FROM NOW()) > 17 THEN TRUE
      ELSE FALSE
    END;
$$;

-- 3. Create function to get time-based payment info
CREATE OR REPLACE FUNCTION get_payment_info(user_type_param INTEGER)
RETURNS JSON
LANGUAGE SQL
STABLE
AS $$
  SELECT json_build_object(
    'server_time', NOW(),
    'server_time_formatted', to_char(NOW(), 'YYYY-MM-DD HH24:MI:SS'),
    'current_hour', EXTRACT(HOUR FROM NOW()),
    'current_minute', EXTRACT(MINUTE FROM NOW()),
    'cod_cutoff_time', '17:30',
    'is_cod_time', (EXTRACT(HOUR FROM NOW()) > 17 OR (EXTRACT(HOUR FROM NOW()) = 17 AND EXTRACT(MINUTE FROM NOW()) >= 30)),
    'user_type', user_type_param,
    'is_cod_eligible_user', (user_type_param = 3),
    'cod_allowed', (
      user_type_param = 3 AND 
      (EXTRACT(HOUR FROM NOW()) > 17 OR (EXTRACT(HOUR FROM NOW()) = 17 AND EXTRACT(MINUTE FROM NOW()) >= 30))
    )
  );
$$;

-- 4. Grant permissions for the functions
GRANT EXECUTE ON FUNCTION get_server_time() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION is_cod_allowed(INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_payment_info(INTEGER) TO anon, authenticated;

-- 5. Test the functions
SELECT get_server_time();
SELECT is_cod_allowed(3) as cod_allowed_type_3;
SELECT is_cod_allowed(1) as cod_allowed_type_1;
SELECT get_payment_info(3) as payment_info_type_3;

-- 6. Add comments
COMMENT ON FUNCTION get_server_time() IS 'Returns server timestamp - tamper-proof time source';
COMMENT ON FUNCTION is_cod_allowed(INTEGER) IS 'Checks if COD is allowed based on server time and user type';
COMMENT ON FUNCTION get_payment_info(INTEGER) IS 'Returns comprehensive payment timing information based on server time';
