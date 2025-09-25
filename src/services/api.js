// Updated API service - now using Supabase directly
import { authAPI, menuAPI, orderAPI, paymentAPI, qrAPI } from './supabaseAPI';

// For backward compatibility, export the same structure
export { authAPI, menuAPI, orderAPI, paymentAPI, qrAPI };

// Default export for backward compatibility
export default {
  authAPI,
  menuAPI,
  orderAPI,
  paymentAPI,
  qrAPI,
};
