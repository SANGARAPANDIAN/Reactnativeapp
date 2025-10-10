-- Remove estimated_time column from database
-- Run this after ensuring all code references are removed

-- Drop the estimated_time column from order_table
ALTER TABLE order_table DROP COLUMN IF EXISTS estimated_time;

-- Note: This will also need updates to the secure order creation function
-- if it exists in the database to remove estimated_time parameter