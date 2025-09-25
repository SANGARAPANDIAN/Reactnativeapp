# 🚀 DEPLOYMENT GUIDE: Fix Dish Quantity & COD Issues

## Issues Being Fixed
1. **Dish quantities not reducing after payment** (Permission denied errors)
2. **COD incorrectly available for Boys Hosteller** (Business logic violation)

## 📋 Deployment Steps

### Step 1: Deploy Database Functions
1. Open your **Supabase Dashboard**
2. Go to **SQL Editor**
3. Copy and paste the entire content of `fix-both-issues.sql`
4. Click **Run** to execute the script

### Step 2: Verify Deployment
1. Run the content of `test-fixes.sql` in SQL Editor
2. Check that both RPC functions are created:
   - `reduce_dish_quantity` 
   - `is_cod_allowed`

### Step 3: Test in Mobile App
1. **Test Boys Hosteller Account:**
   - Log in with Boys Hosteller account
   - Try to place an order
   - **Expected:** COD option should NOT be available
   
2. **Test Girls Hosteller Account:**
   - Log in with Girls Hosteller account before 5:30 PM IST
   - **Expected:** COD should NOT be available
   - Test again after 5:30 PM IST
   - **Expected:** COD should be available

3. **Test Payment Flow:**
   - Place order with online payment
   - Complete payment successfully
   - **Expected:** Dish quantities should reduce automatically

## 🔧 Code Changes Made

### Database Changes
- ✅ Created `reduce_dish_quantity()` RPC function with SECURITY DEFINER
- ✅ Created `is_cod_allowed()` RPC function with time/user type validation
- ✅ Added proper permissions for all functions

### Mobile App Changes  
- ✅ Updated `createOrder()` to use RPC function for COD eligibility
- ✅ Enhanced `reduceDishQuantities()` to use secure RPC approach
- ✅ Added comprehensive logging for debugging

## 🎯 User Type Rules Implemented

| User Type | Number | COD Allowed | Conditions |
|-----------|--------|-------------|------------|
| Day Scholar | 1 | ❌ Never | Must pay online |
| Boys Hosteller | 2 | ❌ Never | Must pay online |
| Girls Hosteller | 3 | ✅ Conditional | Only after 5:30 PM IST |

## 🐛 Troubleshooting

### If COD still shows for Boys Hosteller:
1. Check user_type in database: `SELECT user_id, username, user_type FROM user_table WHERE user_id = [USER_ID]`
2. Verify RPC function is working: `SELECT is_cod_allowed([USER_ID])`
3. Clear app cache and restart

### If dish quantities don't reduce:
1. Check function exists: `SELECT proname FROM pg_proc WHERE proname = 'reduce_dish_quantity'`
2. Test manually: `SELECT reduce_dish_quantity([DISH_ID], 1)`
3. Check app logs for RPC errors

### If getting permission errors:
1. Verify functions have SECURITY DEFINER
2. Check that grants were applied correctly
3. Restart app to clear any cached connections

## 📱 Testing Checklist

- [ ] RPC functions created successfully
- [ ] Boys Hosteller shows COD = false
- [ ] Girls Hosteller COD depends on time
- [ ] Day Scholar shows COD = false  
- [ ] Dish quantities reduce after payment
- [ ] No permission errors in logs
- [ ] Order creation works normally

## 🚨 Important Notes

1. **Time Zone:** All time checks use IST (Asia/Kolkata)
2. **User Types:** Ensure user_type column has correct values (1, 2, or 3)
3. **Permissions:** RPC functions run with elevated permissions to bypass RLS
4. **Logging:** Check React Native logs for detailed payment flow information

## 🎉 Success Indicators

✅ **Issue 1 Fixed:** No more "permission denied" errors for dish updates  
✅ **Issue 2 Fixed:** COD correctly restricted based on user type and time  
✅ **Bonus:** Enhanced logging for better debugging  
✅ **Security:** Proper RLS bypass with SECURITY DEFINER functions
