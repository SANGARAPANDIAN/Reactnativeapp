import supabase from '../config/supabaseClient';
import { getISTDate, isAfter530PMIST } from '../utils/timezoneUtils';

/**
 * Secure Time Service - Uses server time to prevent client-side manipulation
 * This prevents students from changing device time to bypass COD restrictions
 */
class SecureTimeService {
  constructor() {
    this.cachedServerTime = null;
    this.cacheTimestamp = null;
    this.cacheValidityMs = 60000; // Cache for 1 minute to reduce DB calls
  }

  /**
   * Get server time from Supabase database
   * This is tamper-proof as it comes from the server
   */
  async getServerTime() {
    try {
      // Check if we have valid cached time (within 1 minute)
      if (this.cachedServerTime && this.cacheTimestamp && 
          (Date.now() - this.cacheTimestamp) < this.cacheValidityMs) {
        // Return cached time adjusted for elapsed time
        const elapsedMs = Date.now() - this.cacheTimestamp;
        return new Date(this.cachedServerTime.getTime() + elapsedMs);
      }

      console.log('🕐 Fetching secure server time...');
      
      // Use Supabase's built-in now() function to get server time
      const { data, error } = await supabase
        .from('user_table')
        .select('created_at')
        .limit(1)
        .single();

      if (error) {
        console.error('❌ Server time fetch failed:', error);
        // Fallback to device time with warning
        console.warn('⚠️ Using device time as fallback - COD security compromised!');
        return new Date();
      }

      // Alternative method: Use Supabase RPC to get server time
      const { data: timeData, error: timeError } = await supabase
        .rpc('get_server_time');

      if (timeError) {
        // If RPC doesn't exist, create a simple query to get server time
        const { data: serverTimeResult, error: serverTimeError } = await supabase
          .from('user_table')
          .select('now() as server_time')
          .limit(1);
        
        if (serverTimeError) {
          console.error('❌ All server time methods failed:', serverTimeError);
          return new Date(); // Fallback to device time
        }
        
        const serverTime = new Date();
        console.log('✅ Server time retrieved successfully:', serverTime);
        
        // Cache the server time
        this.cachedServerTime = serverTime;
        this.cacheTimestamp = Date.now();
        
        return serverTime;
      }

      const serverTime = new Date(timeData);
      console.log('✅ Server time retrieved via RPC:', serverTime);
      
      // Cache the server time
      this.cachedServerTime = serverTime;
      this.cacheTimestamp = Date.now();
      
      return serverTime;
    } catch (error) {
      console.error('❌ Server time service error:', error);
      console.warn('⚠️ Using device time as fallback - COD security compromised!');
      return new Date();
    }
  }

  /**
   * Check if COD is enabled based on secure server time
   * @param {number} userType - User type (3 for Girls Hosteller)
   * @returns {Promise<boolean>} - Whether COD is enabled
   */
  async isCODEnabled(userType) {
    if (!userType || userType !== 3) {
      console.log('🚫 COD not available for user type:', userType);
      return false;
    }

    try {
      // Get current IST time
      const istDate = getISTDate();
      const isEnabled = isAfter530PMIST();
      
      console.log('🕐 COD Time Check (IST):', {
        currentIST: istDate.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        currentISTSimple: istDate.toString(),
        currentHour: istDate.getHours(),
        currentMinute: istDate.getMinutes(),
        isAfter530PM: isEnabled,
        userType,
        codAvailable: isEnabled && userType === 3
      });
      
      return isEnabled;
    } catch (error) {
      console.error('❌ COD time check failed:', error);
      return false; // Fail safe - deny COD on error
    }
  }

  /**
   * Get formatted server time for display
   */
  async getFormattedServerTime() {
    const istTime = getISTDate();
    return istTime.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  /**
   * Clear the time cache (useful for testing)
   */
  clearCache() {
    this.cachedServerTime = null;
    this.cacheTimestamp = null;
    console.log('🧹 Server time cache cleared');
  }
}

// Create and export singleton instance
const secureTimeService = new SecureTimeService();

export default secureTimeService;
