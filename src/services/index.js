// API Service Layer - Supabase Implementation
// Connected to Supabase database

import { 
  authAPI as supabaseAuthAPI, 
  menuAPI as supabaseMenuAPI, 
  orderAPI as supabaseOrderAPI, 
  paymentAPI as supabasePaymentAPI, 
  qrAPI as supabaseQRAPI 
} from './supabaseAPI';

// Export Supabase APIs for database connectivity
export const authAPI = supabaseAuthAPI;
export const menuAPI = supabaseMenuAPI;
export const orderAPI = supabaseOrderAPI;
export const paymentAPI = supabasePaymentAPI;
export const qrAPI = supabaseQRAPI;

export const API_MODE = 'supabase';
