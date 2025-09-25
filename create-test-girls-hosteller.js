// Script to create a test Girls Hosteller user for testing COD functionality
const { createClient } = require('@supabase/supabase-js');
const crypto = require('crypto');

// Hardcoded for simplicity - replace with your actual values
const SUPABASE_URL = 'https://hnjhjlwdnuglryxkxlpn.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhuamhqbHdkbnVnbHJ5eGt4bHBuIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTczNjM0NTYxMSwiZXhwIjoyMDUxOTIxNjExfQ.TcGLnshLQKM_8m3lF3h8hJeHwfKbOhE7k6QXD3LuL5k';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Simple hash function to match the app's hashing
async function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

async function createTestGirlsHosteller() {
  try {
    const username = 'testgirl';
    const password = 'password123';
    const userType = 3; // Girls Hosteller
    
    // Hash password
    const hashedPassword = await hashPassword(password);
    
    // Check if user already exists
    const { data: existingUser } = await supabase
      .from('user_table')
      .select('user_id, username, user_type')
      .eq('username', username)
      .single();
    
    if (existingUser) {
      console.log('👩 Test Girls Hosteller user already exists:', {
        user_id: existingUser.user_id,
        username: existingUser.username,
        user_type: existingUser.user_type
      });
      
      // Update user_type if it's not 3
      if (existingUser.user_type !== 3) {
        const { error: updateError } = await supabase
          .from('user_table')
          .update({ user_type: 3 })
          .eq('user_id', existingUser.user_id);
        
        if (updateError) {
          console.error('❌ Error updating user type:', updateError);
        } else {
          console.log('✅ Updated user type to Girls Hosteller (3)');
        }
      }
      return;
    }
    
    // Create new user
    const { data: newUser, error: insertError } = await supabase
      .from('user_table')
      .insert([
        {
          username,
          password: hashedPassword,
          role: 'customer',
          user_type: userType,
          created_at: new Date().toISOString()
        }
      ])
      .select()
      .single();
    
    if (insertError) {
      console.error('❌ Error creating user:', insertError);
      return;
    }
    
    console.log('✅ Test Girls Hosteller created successfully:', {
      user_id: newUser.user_id,
      username: newUser.username,
      user_type: newUser.user_type,
      role: newUser.role
    });
    
    console.log('\n📝 Test Credentials:');
    console.log('Username: testgirl');
    console.log('Password: password123');
    console.log('User Type: 3 (Girls Hosteller)');
    console.log('\n💡 Use these credentials to test COD functionality after 5:30 PM IST');
    
  } catch (error) {
    console.error('❌ Error:', error);
  }
}

createTestGirlsHosteller();
