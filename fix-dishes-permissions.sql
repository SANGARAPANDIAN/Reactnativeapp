-- Fix permissions for dishes table to allow quantity updates
-- Run this SQL in your Supabase SQL Editor

-- 1. Check current RLS status for dishes table
SELECT schemaname, tablename, rowsecurity FROM pg_tables WHERE tablename = 'dishes';

-- 2. Disable RLS temporarily for dishes table (or add proper policies)
ALTER TABLE public.dishes DISABLE ROW LEVEL SECURITY;

-- 3. Grant UPDATE permissions to all necessary roles
GRANT UPDATE ON public.dishes TO authenticated;
GRANT UPDATE ON public.dishes TO anon;
GRANT UPDATE ON public.dishes TO service_role;

-- 4. Also ensure SELECT permissions
GRANT SELECT ON public.dishes TO authenticated;
GRANT SELECT ON public.dishes TO anon;
GRANT SELECT ON public.dishes TO service_role;

-- 5. Create RLS policy that allows updates for dish quantity
CREATE POLICY "Enable UPDATE for dish quantities" ON public.dishes
    FOR UPDATE 
    USING (true)
    WITH CHECK (true);

-- 6. Create RLS policy for SELECT
CREATE POLICY "Enable SELECT for dishes" ON public.dishes
    FOR SELECT 
    USING (true);

-- 7. Re-enable RLS with the new policies
ALTER TABLE public.dishes ENABLE ROW LEVEL SECURITY;

-- 8. Alternative approach: Create a stored procedure for quantity updates
CREATE OR REPLACE FUNCTION public.update_dish_quantity(
    p_dish_id INTEGER,
    p_new_quantity INTEGER
)
RETURNS BOOLEAN
SECURITY DEFINER -- This runs with the permissions of the function owner
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
    -- Update the dish quantity
    UPDATE public.dishes 
    SET quantity = p_new_quantity 
    WHERE dish_id = p_dish_id;
    
    -- Check if update was successful
    IF FOUND THEN
        RETURN TRUE;
    ELSE
        RETURN FALSE;
    END IF;
EXCEPTION
    WHEN OTHERS THEN
        RETURN FALSE;
END;
$$;

-- Grant execute permission on the function
GRANT EXECUTE ON FUNCTION public.update_dish_quantity TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_dish_quantity TO anon;
GRANT EXECUTE ON FUNCTION public.update_dish_quantity TO service_role;

-- Verify permissions
SELECT 
    grantee, 
    privilege_type, 
    is_grantable 
FROM information_schema.role_table_grants 
WHERE table_name = 'dishes';

-- Test the update permission
-- UPDATE dishes SET quantity = quantity WHERE dish_id = 15;
