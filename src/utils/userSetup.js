/**
 * Utility script to create a new user in the billing software database
 * This can be run to add test users for mobile app login
 */

// First, let's create a simple user creation API endpoint that can be called
export const createTestUser = async () => {
  try {
    // Import the database helper
    const { BillingDBHelper } = require('./config/supabaseClient');
    
    // Create test users
    const users = [
      { username: 'customer1', password: 'password123', role: 'customer' },
      { username: 'staff1', password: 'staff123', role: 'staff' },
      { username: 'admin1', password: 'admin123', role: 'admin' },
      { username: 'demo', password: 'demo123', role: 'customer' },
    ];

    console.log('Creating test users...');
    
    for (const user of users) {
      try {
        const result = await BillingDBHelper.createUser(user.username, user.password, user.role);
        if (result.error) {
          console.log(`Error creating ${user.username}: ${result.error}`);
        } else {
          console.log(`Successfully created user: ${user.username} (${user.role})`);
        }
      } catch (error) {
        console.log(`Error creating ${user.username}: ${error.message}`);
      }
    }
    
    console.log('Test user creation completed!');
  } catch (error) {
    console.error('Error in createTestUser:', error);
  }
};

// For quick reference, here are the test login credentials:
export const TEST_CREDENTIALS = {
  customer: { username: 'customer1', password: 'password123' },
  staff: { username: 'staff1', password: 'staff123' },
  admin: { username: 'admin1', password: 'admin123' },
  demo: { username: 'demo', password: 'demo123' },
};

console.log('Test credentials available:');
console.log('Customer: username="customer1", password="password123"');
console.log('Staff: username="staff1", password="staff123"');
console.log('Admin: username="admin1", password="admin123"');
console.log('Demo: username="demo", password="demo123"');

// Enhanced helper functions for user management
export const userManagementHelpers = {
  
  // Validate username format
  validateUsername: (username) => {
    const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
    return {
      isValid: usernameRegex.test(username),
      message: usernameRegex.test(username) 
        ? 'Valid username' 
        : 'Username must be 3-20 characters and contain only letters, numbers, and underscores'
    };
  },

  // Validate password strength
  validatePassword: (password) => {
    const checks = {
      length: password.length >= 6,
      hasLetter: /[a-zA-Z]/.test(password),
      hasNumber: /\d/.test(password),
    };
    
    const isValid = Object.values(checks).every(check => check);
    
    return {
      isValid,
      checks,
      message: isValid 
        ? 'Password meets requirements' 
        : 'Password must be at least 6 characters and contain letters and numbers'
    };
  },

  // Generate secure random password
  generateRandomPassword: (length = 12) => {
    const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%';
    let password = '';
    for (let i = 0; i < length; i++) {
      password += charset.charAt(Math.floor(Math.random() * charset.length));
    }
    return password;
  },

  // Check if role is valid
  validateRole: (role) => {
    const validRoles = ['customer', 'staff', 'admin'];
    return {
      isValid: validRoles.includes(role.toLowerCase()),
      validRoles,
      message: validRoles.includes(role.toLowerCase()) 
        ? 'Valid role' 
        : `Role must be one of: ${validRoles.join(', ')}`
    };
  }
};

// Export for use in the app
export default {
  createTestUser,
  TEST_CREDENTIALS,
  userManagementHelpers
};
