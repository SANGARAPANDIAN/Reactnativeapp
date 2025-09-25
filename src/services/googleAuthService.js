// Simplified Google Authentication Service
// Clean implementation with only essential OAuth methods

import * as WebBrowser from 'expo-web-browser';
import Constants from 'expo-constants';
import supabase from '../config/supabaseClient';

// Complete the authentication session for better UX
WebBrowser.maybeCompleteAuthSession();

// Detect if running in Expo Go development environment
const isExpoGo = Constants.appOwnership === 'expo';
const isDevelopment = __DEV__;

console.log('🔧 Environment detection:', {
  isExpoGo,
  isDevelopment,
  appOwnership: Constants.appOwnership,
  platform: Constants.platform
});

class GoogleAuthService {
  /**
   * Initiate Google Sign-In with environment-specific handling
   * Enhanced to work differently in Expo Go vs production builds
   */
  async signInWithGoogle() {
    try {
      console.log('🚀 Starting Google OAuth flow...');
      console.log('🔧 Environment:', { isExpoGo, isDevelopment });
      
      // Different redirect handling for development vs production
      const redirectTo = isExpoGo || isDevelopment 
        ? 'exp://127.0.0.1:19000/--/oauth2redirect'  // Expo Go development
        : 'com.restaurant.app://oauth2redirect';     // Production APK
      
      console.log('🔗 Using redirect URL:', redirectTo);
      
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            hd: 'sece.ac.in',
            prompt: 'select_account',
          },
        },
      });

      if (error) {
        console.error('❌ OAuth initiation error:', error);
        throw error;
      }

      if (!data?.url) {
        throw new Error('No OAuth URL received from Supabase');
      }

      console.log('✅ Opening OAuth browser with URL...');
      console.log('🔗 OAuth URL:', data.url);
      
      // Environment-specific browser options
      const browserOptions = {
        showInRecents: false,
        enableBarCollapsing: false,
        ...(isExpoGo || isDevelopment ? {
          // Additional options for Expo Go development
          createTask: false,
          toolbarColor: '#000000',
          enableDefaultShare: false,
        } : {
          // Production APK options
          preferEphemeralSession: true,
        })
      };
      
      console.log('🔧 Browser options:', browserOptions);
      
      // Open browser with environment-specific options
      const result = await WebBrowser.openAuthSessionAsync(
        data.url, 
        redirectTo,
        browserOptions
      );
      
      console.log('📱 Browser session result:', {
        type: result.type,
        url: result.url ? 'Present' : 'Missing',
        environment: isExpoGo ? 'Expo Go' : 'Production'
      });

      // Handle different result types
      if (result.type === 'cancel') {
        console.log('ℹ️ User cancelled OAuth flow');
        throw new Error('Authentication cancelled by user');
      } else if (result.type === 'dismiss') {
        console.log('ℹ️ OAuth browser dismissed');
        throw new Error('Authentication dismissed');
      } else if (result.type === 'success') {
      console.log('✅ OAuth browser returned success');
      
      if (isExpoGo || isDevelopment) {
        console.log('🔄 Development mode: Adding extra delay for session establishment...');
        // Give Supabase more time to process the OAuth callback in development
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Setup fallback session detection for Expo Go
        this.setupFallbackOAuthDetection();
      }
    }
    
    console.log('✅ OAuth browser session completed');    } catch (error) {
      console.error('❌ Google Sign-In error:', error);
      if (error.message.includes('cancelled') || error.message.includes('dismissed')) {
        throw error; // Re-throw user cancellation errors
      }
      throw new Error(error.message || 'Google Sign-In failed');
    }
  }

  /**
   * Fallback OAuth detection for Expo Go development environment
   * Helps detect when OAuth completes but onAuthStateChange doesn't fire immediately
   */
  setupFallbackOAuthDetection() {
    console.log('🎯 Setting up fallback OAuth detection for Expo Go...');
    
    // Check for OAuth completion with progressive intervals
    const checkIntervals = [1000, 2000, 3000, 5000, 8000, 12000]; // Progressive delays up to 12 seconds
    let checkCount = 0;
    
    const checkOAuthCompletion = async () => {
      try {
        console.log(`🔍 Fallback check ${checkCount + 1}/${checkIntervals.length}...`);
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) {
          console.log(`⚠️ Fallback check ${checkCount + 1} error:`, error.message);
        } else if (session?.user) {
          console.log(`🎉 Fallback detection found OAuth session after ${checkIntervals[checkCount]}ms!`);
          console.log('📧 Session user email:', session.user.email);
          
          // The App.js onAuthStateChange should handle this, but let's ensure it's triggered
          // by refreshing the session which will trigger the auth state change
          try {
            await supabase.auth.refreshSession();
            console.log('🔄 Triggered session refresh to ensure auth state change fires');
          } catch (refreshError) {
            console.log('⚠️ Session refresh error (non-critical):', refreshError.message);
          }
          
          return true; // Session found, stop checking
        } else {
          console.log(`ℹ️ Fallback check ${checkCount + 1}: No session found yet`);
        }
        
        checkCount++;
        if (checkCount < checkIntervals.length) {
          console.log(`⏰ Scheduling next fallback check in ${checkIntervals[checkCount]}ms...`);
          setTimeout(checkOAuthCompletion, checkIntervals[checkCount]);
        } else {
          console.log('⏰ Fallback OAuth detection timeout - no session found after all attempts');
          console.log('💡 If OAuth completed but app is still loading, try pulling down to refresh or restarting');
        }
      } catch (error) {
        console.error(`❌ Fallback OAuth check ${checkCount + 1} failed:`, error);
        checkCount++;
        if (checkCount < checkIntervals.length) {
          setTimeout(checkOAuthCompletion, checkIntervals[checkCount]);
        }
      }
    };
    
    // Start the first check after a brief delay
    setTimeout(checkOAuthCompletion, checkIntervals[0]);
  }

  /**
   * Sign out from Supabase
   */
  async signOut() {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      console.log('✅ Successfully signed out');
    } catch (error) {
      console.error('❌ Sign out error:', error);
      throw error;
    }
  }

  /**
   * Wrapper for Supabase auth state change listener
   */
  onAuthStateChange(callback) {
    return supabase.auth.onAuthStateChange(callback);
  }
}

// Export singleton instance
export const googleAuthService = new GoogleAuthService();
export default googleAuthService;