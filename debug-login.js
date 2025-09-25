// Debug script to test login issue
const crypto = require('crypto');

// Simulate the Expo Crypto hashing (SHA256)
function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

// Test password hashing
const testPassword = 'testpassword123';
const hash1 = hashPassword(testPassword);
const hash2 = hashPassword(testPassword);

console.log('🔐 Password Hashing Test:');
console.log('Original password:', testPassword);
console.log('Hash 1:', hash1);
console.log('Hash 2:', hash2);
console.log('Hashes match:', hash1 === hash2);

// Test different scenarios
const scenarios = [
  { username: 'testuser', password: 'password123' },
  { username: 'admin', password: 'admin123' },
  { username: 'demo', password: 'demo123' }
];

console.log('\n🧪 Testing Hash Generation for Different Passwords:');
scenarios.forEach(({ username, password }) => {
  const hash = hashPassword(password);
  console.log(`User: ${username}, Password: ${password}, Hash: ${hash}`);
});

console.log('\n💡 The issue might be:');
console.log('1. Case sensitivity in username comparison');
console.log('2. Extra whitespace in password');
console.log('3. Different hashing between signup and login');
console.log('4. Database column mismatch (password vs password_hash)');