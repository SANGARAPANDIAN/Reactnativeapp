// Script to check actual Supabase database column names
import supabase from './src/config/supabaseClient.js';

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
      return;
    }
    
    if (data && data.length > 0) {
      const columns = Object.keys(data[0]);
      console.log(`✅ Columns in ${tableName}:`);
      columns.forEach(col => console.log(`   - ${col}`));
    } else {
      console.log(`⚠️  ${tableName} is empty, checking with describe...`);
    }
    
    console.log('');
  } catch (error) {
    console.log(`❌ Failed to check ${tableName}:`, error.message);
  }
}

// Function to check if specific columns exist
async function checkSpecificColumns() {
  console.log('🎯 CHECKING SPECIFIC COLUMNS USED IN CODE:\n');
  
  const columnsToCheck = [
    { table: 'order_table', columns: ['order_id', 'payment_status', 'rz_transaction_id', 'created_at', 'user_id', 'order_status', 'COD'] },
    { table: 'user_table', columns: ['user_id', 'username', 'password', 'role', 'created_at', 'user_type'] },
    { table: 'dishes', columns: ['dish_id', 'name', 'price', 'quantity', 'is_available'] },
    { table: 'dish_categories', columns: ['dish_category_id', 'dish_category_name'] },
    { table: 'order_items', columns: ['order_id', 'dish_id', 'quantity', 'price', 'dish_category_id'] },
    { table: 'bill_table', columns: ['bill_id', 'order_id', 'user_id', 'bill_amount', 'mode_of_payment', 'date_time', 'transaction_id'] }
  ];
  
  for (const tableInfo of columnsToCheck) {
    try {
      const { data, error } = await supabase
        .from(tableInfo.table)
        .select(tableInfo.columns.join(','))
        .limit(1);
      
      if (error) {
        console.log(`❌ ${tableInfo.table}: Error - ${error.message}`);
        
        // Check which specific column might be missing
        for (const col of tableInfo.columns) {
          try {
            const { error: colError } = await supabase
              .from(tableInfo.table)
              .select(col)
              .limit(1);
            
            if (colError) {
              console.log(`   🚫 Missing column: ${col}`);
            } else {
              console.log(`   ✅ Valid column: ${col}`);
            }
          } catch (e) {
            console.log(`   ❓ Cannot check: ${col}`);
          }
        }
      } else {
        console.log(`✅ ${tableInfo.table}: All columns exist`);
      }
    } catch (error) {
      console.log(`❌ ${tableInfo.table}: Failed to check - ${error.message}`);
    }
    console.log('');
  }
}

// Main execution
async function main() {
  console.log('📊 Checking all main tables...\n');
  
  const tables = ['order_table', 'user_table', 'dishes', 'dish_categories', 'order_items', 'bill_table'];
  
  for (const table of tables) {
    await checkTableSchema(table);
  }
  
  await checkSpecificColumns();
  
  console.log('🔍 COMMON COLUMN NAME ISSUES:');
  console.log('- payment_status vs paymentStatus');
  console.log('- rz_transaction_id vs razorpay_transaction_id');
  console.log('- created_at vs createdAt');
  console.log('- dish_category_id vs category_id');
  console.log('- date_time vs created_at (in bill_table)');
  
  console.log('\n✅ Schema check complete!');
}

main().catch(console.error);
