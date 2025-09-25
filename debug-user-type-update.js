// Debug script for user type update issues
// This helps identify why user_type updates are failing

const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://ydifmykmvsdxlcrvqiwe.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlkaWZteWttdnNkeGxjcnZxaXdlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MzU0NzUzMTEsImV4cCI6MjA1MTA1MTMxMX0.gd5gBVQ0W4HGJyK0iP2F0m_Ie_Ft0DqdD-LtQHYJbI4';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function debugUserTypeIssue() {
  console.log('🐛 Debugging User Type Update Issues...\n');

  try {
    // Step 1: Check all users in the database
    console.log('1️⃣ Fetching all users from database...');
    const { data: allUsers, error: usersError } = await supabase
      .from('user_table')
      .select('user_id, username, user_type, created_at, updated_at')
      .order('user_id');

    if (usersError) {
      console.error('❌ Failed to fetch users:', usersError.message);
      return;
    }

    console.log(`✅ Found ${allUsers.length} users:`);
    allUsers.forEach(user => {
      const userTypeLabel = user.user_type === 1 ? 'Day Scholar' : 
                           user.user_type === 2 ? 'Boys Hosteller' : 
                           user.user_type === 3 ? 'Girls Hosteller' : 
                           'Not Set';
      console.log(`   • ID: ${user.user_id} | Username: ${user.username} | Type: ${user.user_type} (${userTypeLabel})`);
    });

    // Step 2: Test update on demo user if exists
    const demoUser = allUsers.find(u => u.username === 'demo');
    if (demoUser) {
      console.log('\n2️⃣ Testing update on demo user...');
      console.log('Demo user before update:', demoUser);
      
      // Try updating to user_type 1 (Day Scholar)
      const testUserType = 1;
      const { data: updateData, error: updateError } = await supabase
        .from('user_table')
        .update({ user_type: testUserType })
        .eq('user_id', demoUser.user_id)
        .select('user_id, username, user_type');

      console.log('Update result:', { updateData, updateError });

      if (updateError) {
        console.error('❌ Update failed:', updateError.message);
      } else {
        console.log('✅ Update successful:', updateData);
        
        // Verify the update
        const { data: verifyData, error: verifyError } = await supabase
          .from('user_table')
          .select('user_id, username, user_type')
          .eq('user_id', demoUser.user_id)
          .single();
          
        console.log('Verification result:', { verifyData, verifyError });
      }
    } else {
      console.log('\n2️⃣ No demo user found for testing');
    }

    // Step 3: Check table schema
    console.log('\n3️⃣ Checking table schema...');
    const { data: schemaData, error: schemaError } = await supabase
      .from('information_schema.columns')
      .select('column_name, data_type, is_nullable, column_default')
      .eq('table_name', 'user_table')
      .order('ordinal_position');

    if (schemaError) {
      console.log('ℹ️ Could not query schema directly, trying alternative method...');
      
      // Alternative: Try to select all columns from one user
      const { data: sampleData, error: sampleError } = await supabase
        .from('user_table')
        .select('*')
        .limit(1);
        
      if (sampleData && sampleData.length > 0) {
        console.log('✅ Available columns:', Object.keys(sampleData[0]));
      }
    } else {
      console.log('✅ Table schema:');
      schemaData.forEach(col => {
        console.log(`   • ${col.column_name}: ${col.data_type} (nullable: ${col.is_nullable})`);
      });
    }

    // Step 4: Test permissions
    console.log('\n4️⃣ Testing table permissions...');
    
    // Try to select data
    const { data: selectTest, error: selectError } = await supabase
      .from('user_table')
      .select('user_id')
      .limit(1);
      
    console.log(selectTest ? '✅ SELECT permission: OK' : `❌ SELECT permission: ${selectError?.message}`);
    
    // Try to update data (if we have a test user)
    if (demoUser) {
      const { error: updateTestError } = await supabase
        .from('user_table')
        .update({ user_type: demoUser.user_type }) // Update to same value
        .eq('user_id', demoUser.user_id);
        
      console.log(updateTestError ? `❌ UPDATE permission: ${updateTestError.message}` : '✅ UPDATE permission: OK');
    }

    // Step 5: Common issues analysis
    console.log('\n5️⃣ Common Issues Analysis:');
    
    // Check for users with null user_type
    const usersWithoutType = allUsers.filter(u => u.user_type === null || u.user_type === undefined);
    console.log(`🔍 Users without user_type: ${usersWithoutType.length}`);
    usersWithoutType.forEach(user => {
      console.log(`   • ${user.username} (ID: ${user.user_id})`);
    });
    
    // Check for potential ID type mismatches
    console.log('\n🔍 User ID types analysis:');
    allUsers.forEach(user => {
      console.log(`   • ${user.username}: ID = ${user.user_id} (type: ${typeof user.user_id})`);
    });

    console.log('\n🏁 Debug Analysis Complete!');
    console.log('\n💡 Next Steps:');
    console.log('1. Check the logs above for any permission errors');
    console.log('2. Verify user IDs match between app state and database');
    console.log('3. Ensure the user_type column exists and has proper constraints');
    console.log('4. Test with a specific user ID that exists in the database');

  } catch (error) {
    console.error('❌ Debug script failed:', error.message);
    console.log('\n🔧 Troubleshooting:');
    console.log('1. Check your Supabase credentials');
    console.log('2. Verify your database connection');
    console.log('3. Make sure the user_table exists');
  }
}

// Run the debug analysis
debugUserTypeIssue().catch(console.error);
