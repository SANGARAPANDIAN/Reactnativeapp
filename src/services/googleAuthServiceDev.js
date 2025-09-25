import supabase from '../config/supabaseClient';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';

// Complete the auth session
WebBrowser.maybeCompleteAuthSession();

class GoogleAuthService {
  static async signInWithGoogle() {
    try {
      console.log('🚀 Starting Google OAuth sign-in...');

      // Create redirect URI using expo-linking
      const redirectTo = Linking.createURL('auth-callback');
      console.log('🔗 Redirect URI:', redirectTo);

      // Start OAuth flow
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          skipBrowserRedirect: Platform.OS !== 'web',
        },
      });

      if (error) {
        console.error('❌ OAuth error:', error);
        throw error;
      }

      console.log('✅ OAuth initiated:', data);
      
      // Open the OAuth URL in browser
      if (data?.url) {
        await WebBrowser.openBrowserAsync(data.url);
      }

      return { success: true, data };

    } catch (error) {
      console.error('💥 Google sign-in failed:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to sign in with Google' 
      };
    }
  }

  static async handleAuthCallback(url) {
    try {
      console.log('🔄 Handling auth callback:', url);

      const { data, error } = await supabase.auth.getSessionFromUrl({ url });

      if (error) {
        console.error('❌ Auth callback error:', error);
        throw error;
      }

      if (data?.session) {
        console.log('✅ Authentication successful:', {
          user: data.session.user.email,
          provider: data.session.user.app_metadata?.provider,
        });

        // Create or update user profile after successful authentication
        if (data.session.user) {
          await this.createOrUpdateUserProfile(data.session.user);
        }

        return {
          success: true,
          session: data.session,
          user: data.session.user,
        };
      }

      throw new Error('No session received from OAuth callback');

    } catch (error) {
      console.error('💥 Auth callback failed:', error);
      return {
        success: false,
        error: error.message || 'Authentication failed',
      };
    }
  }

  /**
   * Creates or updates user profile in our custom users table
   * Username from email, password as NULL, role as customer
   */
  static async createOrUpdateUserProfile(user) {
    try {
      console.log('👤 Creating/updating user profile for:', user.email);

      // Extract name from email (part before @)
      const username = user.email.split('@')[0];
      const displayName = user.user_metadata?.full_name || user.user_metadata?.name || username;

      // Check if user exists in our custom users table
      const { data: existingUser, error: fetchError } = await supabase
        .from('users')
        .select('*')
        .eq('email', user.email)
        .single();

      if (fetchError && fetchError.code !== 'PGRST116') { // PGRST116 is "not found" error
        console.error('❌ Error fetching user:', fetchError);
        throw fetchError;
      }

      if (existingUser) {
        // Update existing user
        const { data: updatedUser, error: updateError } = await supabase
          .from('users')
          .update({
            name: displayName,
            last_login: new Date().toISOString(),
            auth_provider: 'google',
            updated_at: new Date().toISOString()
          })
          .eq('email', user.email)
          .select()
          .single();

        if (updateError) {
          console.error('❌ Error updating user:', updateError);
          throw updateError;
        }

        console.log('✅ User profile updated:', updatedUser);
        return updatedUser;
      } else {
        // Create new user
        const { data: newUser, error: createError } = await supabase
          .from('users')
          .insert({
            email: user.email,
            name: displayName,
            username: username,
            password: null, // NULL password for Google OAuth users
            role: 'customer', // Default role as customer
            auth_provider: 'google',
            is_active: true,
            last_login: new Date().toISOString(),
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          })
          .select()
          .single();

        if (createError) {
          console.error('❌ Error creating user:', createError);
          throw createError;
        }

        console.log('✅ New user profile created:', newUser);
        return newUser;
      }
    } catch (error) {
      console.error('💥 Failed to create/update user profile:', error);
      throw error;
    }
  }

  static async signOut() {
    try {
      const { error } = await supabase.auth.signOut();
      
      if (error) {
        throw error;
      }

      console.log('✅ Sign out successful');
      return { success: true };

    } catch (error) {
      console.error('💥 Sign out failed:', error);
      return {
        success: false,
        error: error.message || 'Failed to sign out',
      };
    }
  }

  static async getCurrentUser() {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();

      if (error) {
        throw error;
      }

      let userProfile = null;
      if (session?.user) {
        // Get user profile from our custom users table
        const { data: profile, error: profileError } = await supabase
          .from('users')
          .select('*')
          .eq('email', session.user.email)
          .single();

        if (!profileError) {
          userProfile = profile;
        }
      }

      return {
        success: true,
        user: session?.user || null,
        userProfile,
        session,
      };

    } catch (error) {
      console.error('💥 Get current user failed:', error);
      return {
        success: false,
        error: error.message,
        user: null,
        userProfile: null,
      };
    }
  }

  /**
   * Get user profile from custom users table
   */
  static async getUserProfile(email) {
    try {
      const { data: profile, error } = await supabase
        .from('users')
        .select('*')
        .eq('email', email)
        .single();

      if (error) {
        console.error('❌ Error fetching user profile:', error);
        return { success: false, error: error.message, profile: null };
      }

      return { success: true, profile };
    } catch (error) {
      console.error('💥 Get user profile failed:', error);
      return { success: false, error: error.message, profile: null };
    }
  }

  /**
   * Update user profile
   */
  static async updateUserProfile(email, updates) {
    try {
      const { data: updatedProfile, error } = await supabase
        .from('users')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('email', email)
        .select()
        .single();

      if (error) {
        console.error('❌ Error updating user profile:', error);
        return { success: false, error: error.message };
      }

      return { success: true, profile: updatedProfile };
    } catch (error) {
      console.error('💥 Update user profile failed:', error);
      return { success: false, error: error.message };
    }
  }
}

export default GoogleAuthService;
