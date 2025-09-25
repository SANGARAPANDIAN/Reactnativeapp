// Simple database schema checker for Node.js
const { createClient } = require('@supabase/supabase-js');

// Use your actual Supabase credentials
const SUPABASE_URL = 'https://hzirevnljvyyqdeuwzkt.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh6aXJldm5sanZ5eXFkZXV3emt0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTU3NzkwNzgsImV4cCI6MjA3MTM1NTA3OH0.BgIQfT9M3sg-MhVuZ-eUcE4skwXwit7Y5ulSN-utQf0';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

console.log('=== SUPABASE DATABASE SCHEMA CHECKER ===\n');

// Function to check table schema
async function checkTableSchema(tableName) {
  try {
    console.log(`🔍 Checking table: ${tableName}`);
    
    // Get a sample record to see column names
    const { data, error } = await supabase
      .from(tableName)
      .select('*')
      .limit(1);
    
    if (error) {
      console.log(`❌ Error accessing ${tableName}:`, error.message);
      return null;
    }
    
    if (data && data.length > 0) {
      const columns = Object.keys(data[0]);
      console.log(`✅ Columns in ${tableName}:`);
      columns.forEach(col => console.log(`   - ${col}`));
      return columns;
    } else {
      console.log(`⚠️  ${tableName} is empty, cannot determine columns`);
      return null;
    }
  } catch (error) {
    console.log(`❌ Failed to check ${tableName}:`, error.message);
    return null;
  }
}

// Function to check specific columns used in our code
async function checkCodeColumns() {
  console.log('\n🎯 CHECKING COLUMNS USED IN CODE:\n');
  
  const codeColumns = {
    'order_table': ['payment_status', 'rz_transaction_id', 'created_at', 'order_status', 'COD'],
    'user_table': ['user_type', 'username', 'password', 'role', 'created_at'],
    'dishes': ['dish_id', 'name', 'price', 'quantity', 'is_available'],
    'bill_table': ['date_time', 'transaction_id', 'mode_of_payment', 'bill_amount']
  };
  
  for (const [tableName, columns] of Object.entries(codeColumns)) {
    console.log(`🔍 Testing ${tableName} columns:`);
    
    for (const column of columns) {
      try {
        const { error } = await supabase
          .from(tableName)
          .select(column)
          .limit(1);
        
        if (error) {
          console.log(`   ❌ ${column}: ${error.message}`);
        } else {
          console.log(`   ✅ ${column}: EXISTS`);
        }
      } catch (e) {
        console.log(`   ❓ ${column}: Cannot test`);
      }
    }
    console.log('');
  }
}

// Main execution
async function main() {
  console.log('📊 Checking main tables...\n');
  
  const tables = ['order_table', 'user_table', 'dishes', 'dishes_category', 'order_items', 'bill_table'];
  
  for (const table of tables) {
    await checkTableSchema(table);
    console.log('');
  }
  
  await checkCodeColumns();
  
  console.log('💡 COMMON FIXES NEEDED:');
  console.log('If you see errors above, you may need to update column names in the code');
  console.log('or add missing columns to your database tables.');
  
  console.log('\n✅ Schema check complete!');
}

main().catch(console.error);
