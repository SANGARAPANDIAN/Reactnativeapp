// Check for category table names
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://hzirevnljvyyqdeuwzkt.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh6aXJldm5sanZ5eXFkZXV3emt0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTU3NzkwNzgsImV4cCI6MjA3MTM1NTA3OH0.BgIQfT9M3sg-MhVuZ-eUcE4skwXwit7Y5ulSN-utQf0';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

async function findCategoryTable() {
  console.log('🔍 Looking for category table...\n');
  
  const possibleNames = [
    'dish_categories',
    'dishcategories', 
    'categories',
    'dish_category',
    'dishcategory',
    'food_categories',
    'menu_categories'
  ];
  
  for (const tableName of possibleNames) {
    try {
      const { data, error } = await supabase
        .from(tableName)
        .select('*')
        .limit(1);
      
      if (!error && data) {
        console.log(`✅ Found table: ${tableName}`);
        if (data.length > 0) {
          console.log('   Columns:', Object.keys(data[0]));
        }
        console.log('');
      }
    } catch (e) {
      // Ignore errors for non-existent tables
    }
  }
  
  // Also check what foreign key relationship exists for dish_category_id
  console.log('🔍 Checking dishes table for category relationship...\n');
  
  try {
    const { data, error } = await supabase
      .from('dishes')
      .select('dish_category_id')
      .limit(5);
    
    if (!error && data) {
      console.log('✅ dish_category_id values in dishes table:');
      data.forEach((dish, i) => {
        console.log(`   Record ${i + 1}: dish_category_id = ${dish.dish_category_id}`);
      });
    }
  } catch (e) {
    console.log('❌ Error checking dishes:', e.message);
  }
}

findCategoryTable().catch(console.error);
