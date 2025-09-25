// Constants for the app
import Constants from 'expo-constants';

// Get environment variables from app config
const getEnvVar = (name) => {
  // First try from Constants.expoConfig.extra
  if (Constants.expoConfig?.extra?.[name]) {
    return Constants.expoConfig.extra[name];
  }
  
  // Then try from process.env with EXPO_PUBLIC_ prefix
  if (process.env[`EXPO_PUBLIC_${name}`]) {
    return process.env[`EXPO_PUBLIC_${name}`];
  }
  
  // Finally try without prefix
  if (process.env[name]) {
    return process.env[name];
  }
  
  return null;
};

export const Config = {
  SUPABASE_URL: getEnvVar('SUPABASE_URL') || 'https://hzirevnljvyyqdeuwzkt.supabase.co',
  SUPABASE_ANON_KEY: getEnvVar('SUPABASE_ANON_KEY') || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh6aXJldm5sanZ5eXFkZXV3emt0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTU3NzkwNzgsImV4cCI6MjA3MTM1NTA3OH0.BgIQfT9M3sg-MhVuZ-eUcE4skwXwit7Y5ulSN-utQf0',
  SUPABASE_SERVICE_ROLE_KEY: getEnvVar('SUPABASE_SERVICE_ROLE_KEY') || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh6aXJldm5sanZ5eXFkZXV3emt0Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1NTc3OTA3OCwiZXhwIjoyMDcxMzU1MDc4fQ.hkf0wKAj1DDiQQ8zWXPFDbAOucfihcxplFvPKo1WtLg',
  JWT_SECRET: getEnvVar('JWT_SECRET') || 'your-super-secret-jwt-key-change-this-in-production',
  APP_ENV: getEnvVar('APP_ENV') || 'development',
  API_TIMEOUT: parseInt(getEnvVar('API_TIMEOUT') || '10000'),
};

console.log('📱 App Config loaded:', {
  supabaseUrl: Config.SUPABASE_URL ? `${Config.SUPABASE_URL.substring(0, 30)}...` : 'Missing',
  hasAnonKey: !!Config.SUPABASE_ANON_KEY,
  environment: Config.APP_ENV
});
