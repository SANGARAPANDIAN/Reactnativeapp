import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { authAPI } from '../../services';
import { ERROR_MESSAGES } from '../../constants/config';

// Async thunks for API calls
export const signup = createAsyncThunk(
  'auth/signup',
  async ({ username, password }, { rejectWithValue }) => {
    try {
      console.log('🔐 Redux signup thunk called with:', { username, password: password ? 'PROVIDED' : 'NOT PROVIDED' });
      const response = await authAPI.signup({ username, password });
      console.log('✅ Signup API response:', response);
      return response;
    } catch (error) {
      console.error('❌ Signup thunk error:', error);
      return rejectWithValue(error.message || ERROR_MESSAGES.NETWORK_ERROR);
    }
  }
);

export const login = createAsyncThunk(
  'auth/login',
  async ({ username, password }, { rejectWithValue }) => {
    try {
      const response = await authAPI.login({ username, password });
      return response;
    } catch (error) {
      return rejectWithValue(error.message || ERROR_MESSAGES.NETWORK_ERROR);
    }
  }
);

export const googleLogin = createAsyncThunk(
  'auth/googleLogin',
  async (_, { rejectWithValue }) => {
    try {
      console.log('🚀 Starting Google OAuth flow...');
      const googleAuthService = (await import('../../services/googleAuthService')).default;
      
      // Just trigger OAuth - onAuthStateChange handler will do the rest
      await googleAuthService.signInWithGoogle();
      
      console.log('✅ OAuth flow initiated - global handler will process result');
      return { initiated: true };
    } catch (error) {
      console.error('❌ Google OAuth error:', error);
      return rejectWithValue(error.message || 'Google Sign-In failed');
    }
  }
);

export const restoreSession = createAsyncThunk(
  'auth/restoreSession',
  async (_, { rejectWithValue }) => {
    try {
      console.log('🔍 Attempting to restore session...');
      
      // First try traditional API session
      const response = await authAPI.getCurrentSession();
      if (response.success && response.data) {
        console.log('✅ Traditional session restored');
        return response.data;
      }
      
      // If traditional fails, try Supabase session (for OAuth users)
      console.log('🔄 Checking Supabase session for OAuth users...');
      const { googleAuthService } = await import('../../services/googleAuthService');
      const supabase = await import('../../config/supabaseClient');
      
      const { data: { session }, error } = await supabase.default.auth.getSession();
      
      if (error) {
        console.log('❌ Supabase session error:', error.message);
        return rejectWithValue('No active session');
      }
      
      if (session?.user) {
        console.log('🎉 Found active Supabase session, integrating...');
        
        // Extract user data and integrate with user_table
        const userData = googleAuthService.extractUserData(session.user);
        const { googleAuthIntegration } = await import('../../services/googleAuthIntegration');
        const userTableData = await googleAuthIntegration.getOrCreateUserTableEntry(userData, session);
        
        if (userTableData) {
          console.log('✅ Supabase session restored and integrated');
          return {
            user: {
              user_id: userTableData.user_id,
              username: userTableData.username,
              email: userData.email,
              role: userTableData.role,
              user_type: userTableData.user_type,
              google_auth: true
            },
            token: session.access_token
          };
        }
      }
      
      console.log('ℹ️ No active session found');
      return rejectWithValue('No active session');
      
    } catch (error) {
      console.error('❌ Session restoration error:', error);
      return rejectWithValue(error.message || ERROR_MESSAGES.NETWORK_ERROR);
    }
  }
);

export const refreshUserData = createAsyncThunk(
  'auth/refreshUserData',
  async (_, { getState, rejectWithValue }) => {
    try {
      const { user } = getState().auth;
      if (!user || !user.user_id) {
        return rejectWithValue('No user logged in');
      }
      
      const response = await authAPI.getCurrentSession();
      if (response.success && response.data) {
        return response.data;
      } else {
        return rejectWithValue('Failed to refresh user data');
      }
    } catch (error) {
      return rejectWithValue(error.message || ERROR_MESSAGES.NETWORK_ERROR);
    }
  }
);

export const logoutAsync = createAsyncThunk(
  'auth/logout',
  async (_, { getState, rejectWithValue }) => {
    try {
      const { token } = getState().auth;
      
      // Call logout API
      const response = await authAPI.logout(token);
      
      // Clear persisted auth data
      await AsyncStorage.removeItem('persist:auth');
      await AsyncStorage.removeItem('persist:root');
      
      return response;
    } catch (error) {
      // Still clear persisted data even if API call fails
      try {
        await AsyncStorage.removeItem('persist:auth');
        await AsyncStorage.removeItem('persist:root');
      } catch (storageError) {
        console.error('Error clearing storage:', storageError);
      }
      
      return rejectWithValue(error.message || ERROR_MESSAGES.NETWORK_ERROR);
    }
  }
);

const initialState = {
  user: null,
  isAuthenticated: false,
  loading: false,
  error: null,
  token: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    logout: (state) => {
      state.user = null;
      state.isAuthenticated = false;
      state.token = null;
      state.error = null;
      state.loading = false;
      
      // Clear persisted storage
      AsyncStorage.removeItem('persist:auth').catch(console.error);
      AsyncStorage.removeItem('persist:root').catch(console.error);
    },
    oauthSuccess: (state, action) => {
      console.log('🎯 Redux OAuth success reducer triggered');
      console.log('📊 OAuth payload received:', JSON.stringify(action.payload, null, 2));
      state.loading = false;
      state.isAuthenticated = true;
      state.user = action.payload.user;
      state.token = action.payload.token;
      state.error = null;
      console.log('✅ Redux state updated - isAuthenticated:', state.isAuthenticated);
      console.log('👤 User data stored:', JSON.stringify(state.user, null, 2));
    },
  },
  extraReducers: (builder) => {
    // Signup
    builder
      .addCase(signup.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(signup.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.error = null;
      })
      .addCase(signup.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });

    // Login
    builder
      .addCase(login.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.loading = false;
        state.isAuthenticated = true;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.error = null;
      })
      .addCase(login.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });

    // Google Login
    builder
      .addCase(googleLogin.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(googleLogin.fulfilled, (state, action) => {
        // Just set loading to false - global listener will dispatch oauthSuccess
        state.loading = false;
        state.error = null;
      })
      .addCase(googleLogin.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });

    // Restore Session
    builder
      .addCase(restoreSession.pending, (state) => {
        console.log('🔍 Session restoration in progress...');
        state.loading = true;
        state.error = null;
      })
      .addCase(restoreSession.fulfilled, (state, action) => {
        console.log('🔄 Session restoration successful');
        state.loading = false;
        state.isAuthenticated = true;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.error = null;
      })
      .addCase(restoreSession.rejected, (state) => {
        console.log('⚠️ Session restoration failed - only clearing if not already authenticated via OAuth');
        state.loading = false;
        // Don't override authentication state if user is already authenticated (from OAuth)
        if (!state.isAuthenticated) {
          state.isAuthenticated = false;
          state.user = null;
          state.token = null;
        }
        state.error = null;
      });

    // Refresh User Data
    builder
      .addCase(refreshUserData.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(refreshUserData.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
        state.token = action.payload.token;
        state.error = null;
      })
      .addCase(refreshUserData.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });

    // Logout
    builder
      .addCase(logoutAsync.pending, (state) => {
        state.loading = true;
      })
      .addCase(logoutAsync.fulfilled, (state) => {
        state.user = null;
        state.isAuthenticated = false;
        state.token = null;
        state.error = null;
        state.loading = false;
      })
      .addCase(logoutAsync.rejected, (state) => {
        state.user = null;
        state.isAuthenticated = false;
        state.token = null;
        state.error = null;
        state.loading = false;
      });
  },
});

export const { clearError, logout, oauthSuccess } = authSlice.actions;
export default authSlice.reducer;
