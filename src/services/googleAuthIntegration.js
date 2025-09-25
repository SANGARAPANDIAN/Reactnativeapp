// Simplified Google Authentication Integration
// Only handles OAuth trigger - App.js global handler does the rest

import googleAuthService from './googleAuthService';

class GoogleAuthIntegration {
  /**
   * Simply trigger Google OAuth flow
   * Global onAuthStateChange handler in App.js will handle user_table integration
   */
  async handleGoogleLogin() {
    try {
      console.log('🚀 Triggering Google OAuth...');
      await googleAuthService.signInWithGoogle();
      console.log('✅ OAuth initiated - global handler will process result');
    } catch (error) {
      console.error('❌ OAuth trigger failed:', error);
      throw error;
    }
  }

  /**
   * Sign out from Google
   */
  async signOut() {
    try {
      console.log('🚪 Signing out from Google...');
      await googleAuthService.signOut();
      console.log('✅ Google sign out successful');
      return true;
    } catch (error) {
      console.error('❌ Google sign out error:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const googleAuthIntegration = new GoogleAuthIntegration();
export default googleAuthIntegration;