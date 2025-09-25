// Debug script to check demo user and fix password hash
const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://hzirevnljvyyqdeuwzkt.supabase.co';
const anonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh6aXJldm5sanZ5eXFkZXV3emt0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTU3NzkwNzgsImV4cCI6MjA3MTM1NTA3OH0.BgIQfT9M3sg-MhVuZ-eUcE4skwXwit7Y5ulSN-utQf0';

const supabase = createClient(supabaseUrl, anonKey);

// Hash password using SHA-256 (same as app)
const crypto = require('crypto');
function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

async function debugDemoUser() {
  try {
    console.log('🔍 Debugging demo user login issue...\n');

    // Check if demo user exists
    console.log('1️⃣ Checking if demo user exists...');
    const { data: users, error } = await supabase
      .from('user_table')
      .select('*')
      .eq('username', 'demo');

    if (error) {
      console.error('❌ Error checking user:', error);
      return;
    }

    if (users.length === 0) {
      console.log('❌ Demo user not found!');
      return;
    }

    const user = users[0];
    console.log('✅ Demo user found:');
    console.log('   User ID:', user.user_id);
    console.log('   Username:', user.username);
    console.log('   Role:', user.role);
    console.log('   Stored password hash:', user.password);

    // Check password hash
    console.log('\n2️⃣ Checking password hash...');
    const expectedHash = hashPassword('demo123');
    console.log('   Expected hash for "demo123":', expectedHash);
    console.log('   Stored hash in database:    ', user.password);
    console.log('   Hashes match:', expectedHash === user.password ? '✅ YES' : '❌ NO');

    if (expectedHash !== user.password) {
      console.log('\n🔧 Password hash mismatch detected! This is the issue.');
      console.log('\n📋 To fix this, run this SQL in your Supabase dashboard:');
      console.log('----------------------------------------');
      console.log(`UPDATE user_table SET password = '${expectedHash}' WHERE username = 'demo';`);
      console.log('----------------------------------------');
    } else {
      console.log('\n✅ Password hash is correct. The issue might be elsewhere.');
      
      // Test the actual login query
      console.log('\n3️⃣ Testing login query...');
      const { data: loginTest, error: loginError } = await supabase
        .from('user_table')
        .select('*')
        .eq('username', 'demo')
        .eq('password', expectedHash)
        .single();

      if (loginError) {
        console.log('❌ Login query failed:', loginError);
      } else {
        console.log('✅ Login query successful:', loginTest);
      }
    }

  } catch (error) {
    console.error('💥 Debug error:', error);
  }
}

debugDemoUser();
