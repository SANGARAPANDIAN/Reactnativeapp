import React, { useEffect, useRef } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { Provider } from 'react-redux';
import { Provider as PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppState } from 'react-native';
import { useSelector, useDispatch } from 'react-redux';
import Toast from 'react-native-toast-message';
import { PersistGate } from 'redux-persist/integration/react';
import OfflineNotification from './src/components/OfflineNotification';

import store, { persistor } from './src/redux/store';
import AuthNavigator from './src/navigation/AuthNavigator';
import AppNavigator from './src/navigation/AppNavigator';
import { theme } from './src/constants/theme';
import ErrorBoundary from './src/components/ErrorBoundary';
import { ToastProvider } from './src/contexts/ToastContext';
import { LoadingProvider } from './src/contexts/LoadingContext';
import AlarmModalProvider from './src/components/AlarmModalProvider';
import { oauthSuccess } from './src/redux/slices/authSlice';
import NotificationService from './src/services/NotificationService';
import { EnhancedAppLoader } from './src/components/EnhancedLoaders';

const Stack = createStackNavigator();

const AppContent = () => {
  try {
    const dispatch = useDispatch();
    const { isAuthenticated, loading, user } = useSelector(state => state.auth);
    const appState = useRef(AppState.currentState);

    // Debug auth state changes
    useEffect(() => {
      console.log('🔍 Auth state changed:', {
        isAuthenticated,
        hasUser: !!user,
        userId: user?.user_id,
        username: user?.username,
        loading
      });
      
      if (isAuthenticated && user) {
        console.log('🎉 User authenticated! Should navigate to Main/Menu screen');
        console.log('👤 Authenticated user details:', {
          user_id: user.user_id,
          username: user.username,
          email: user.email,
          role: user.role,
          user_type: user.user_type
        });
      }
    }, [isAuthenticated, user, loading]);

    // Enhanced app state monitoring for OAuth return detection
    useEffect(() => {
      const handleAppStateChange = async (nextAppState) => {
        console.log('📱 App state changed from', appState.current, 'to', nextAppState);
        
        if (appState.current.match(/inactive|background/) && nextAppState === 'active') {
          console.log('🔄 App returned to foreground - checking for OAuth completion...');
          
          // Multiple session checks with increasing delays to catch OAuth completion
          const checkSessions = [500, 1000, 2000, 3000]; // Progressive delays
          let sessionFound = false;
          
          const scheduleSessionCheck = (delay, index) => {
            if (sessionFound) return; // Skip if session already found
            
            setTimeout(async () => {
              if (sessionFound) return; // Skip if session was found by another check
              
              try {
                const supabase = (await import('./src/config/supabaseClient')).default;
                const { data: { session }, error } = await supabase.auth.getSession();
                
                if (error) {
                  console.log(`⚠️ Session check error after ${delay}ms:`, error.message);
                } else if (session?.user && !isAuthenticated) {
                  sessionFound = true; // Mark session as found
                  console.log(`🎉 Found OAuth session after ${delay}ms - processing manually...`);
                  
                  // Manually trigger the auth processing since onAuthStateChange might not fire
                  const processAuthSession = async (event, session) => {
                    console.log('🔄 Manual auth processing triggered');
                    if (session?.user) {
                      try {
                        const email = session.user.email;
                        if (!email || !email.endsWith('@sece.ac.in')) {
                          throw new Error('Only sece.ac.in email addresses are allowed');
                        }

                        const supabaseUserId = session.user.id;
                        console.log('🔍 Manual query for user_id:', supabaseUserId);

                        const { data: userProfile, error } = await supabase
                          .from('user_table')
                          .select('*')
                          .eq('user_id', supabaseUserId)
                          .single();

                        if (userProfile) {
                          console.log('✅ Manual auth: Found user profile');
                          dispatch(oauthSuccess({
                            user: userProfile,
                            token: session.access_token
                          }));
                          console.log('🎉 Manual authentication successful!');
                        } else {
                          console.log('⚠️ Manual auth: Creating user profile...');
                          const fullName = session.user.user_metadata?.full_name || 
                                         session.user.user_metadata?.name || 
                                         'Google User';
                          
                          const { data: newUserProfile, error: insertError } = await supabase
                            .from('user_table')
                            .insert([{
                              user_id: supabaseUserId,
                              username: fullName,
                              email: email,
                              role: 'customer',
                              user_type: 1,
                              password: '',
                              created_at: new Date().toISOString(),
                              updated_at: new Date().toISOString(),
                            }])
                            .select()
                            .single();

                          if (!insertError && newUserProfile) {
                            console.log('✅ Manual auth: Created new user profile');
                            dispatch(oauthSuccess({
                              user: newUserProfile,
                              token: session.access_token
                            }));
                            console.log('🎉 Manual authentication with new user successful!');
                          }
                        }
                      } catch (error) {
                        console.error('❌ Manual auth processing failed:', error);
                      }
                    }
                  };
                  
                  await processAuthSession('MANUAL_TRIGGER', session);
                } else {
                  console.log(`ℹ️ No new session after ${delay}ms (isAuth: ${isAuthenticated})`);
                }
              } catch (error) {
                console.error(`❌ Error checking session after ${delay}ms:`, error);
              }
            }, delay);
          };
          
          // Schedule all session checks
          checkSessions.forEach((delay, index) => {
            scheduleSessionCheck(delay, index);
          });
        }
        
        appState.current = nextAppState;
      };

      const subscription = AppState.addEventListener('change', handleAppStateChange);
      return () => subscription?.remove();
    }, [isAuthenticated, dispatch]);

    // Enhanced Global Authentication Handler
    useEffect(() => {
      console.log('👂 Setting up enhanced authentication handler...');
      
      const setupAuthHandler = async () => {
        try {
          const googleAuthService = (await import('./src/services/googleAuthService')).default;
          const supabase = (await import('./src/config/supabaseClient')).default;
          
          // Check for existing session on startup
          console.log('🔍 Checking for existing Supabase session...');
          const { data: { session: existingSession }, error: sessionError } = await supabase.auth.getSession();
          
          if (sessionError) {
            console.log('⚠️ Session check error:', sessionError.message);
          } else if (existingSession?.user) {
            console.log('🎉 Found existing session on startup:', {
              userId: existingSession.user.id,
              email: existingSession.user.email
            });
            // Process existing session
            await processAuthSession('EXISTING_SESSION', existingSession);
          } else {
            console.log('ℹ️ No existing session found');
          }
          
          // Set up auth state change listener
          const { data: { subscription } } = googleAuthService.onAuthStateChange(async (event, session) => {
            console.log('🔄 Auth state change detected:', { 
              event, 
              hasSession: !!session,
              userId: session?.user?.id,
              email: session?.user?.email 
            });

            await processAuthSession(event, session);
          });

          // Also listen for manual session refresh (useful for debugging)
          window.checkAuthSession = async () => {
            console.log('🔍 Manual session check triggered...');
            const { data: { session }, error } = await supabase.auth.getSession();
            if (error) {
              console.log('❌ Manual session check error:', error);
            } else if (session) {
              console.log('✅ Manual session check found session:', session.user?.email);
              await processAuthSession('MANUAL_CHECK', session);
            } else {
              console.log('ℹ️ Manual session check: No session found');
            }
          };

          // Process authentication session
          async function processAuthSession(event, session) {
            if ((event === 'SIGNED_IN' || event === 'EXISTING_SESSION') && session?.user) {
              console.log('✅ Processing user authentication...');
              
              try {
                // Log detailed session info
                console.log('📋 Session details:', {
                  userId: session.user.id,
                  email: session.user.email,
                  provider: session.user.app_metadata?.provider,
                  accessToken: session.access_token ? 'Present' : 'Missing'
                });

                // Validate email domain
                const email = session.user.email;
                if (!email || !email.endsWith('@sece.ac.in')) {
                  throw new Error('Only sece.ac.in email addresses are allowed');
                }

                // Get unique ID from session.user.id
                const supabaseUserId = session.user.id;
                console.log('🔍 Querying user_table for user_id:', supabaseUserId);

                // Query user_table for complete profile
                const { data: userProfile, error } = await supabase
                  .from('user_table')
                  .select('*')
                  .eq('user_id', supabaseUserId)
                  .single();

                console.log('📊 Database query result:', {
                  foundProfile: !!userProfile,
                  error: error?.message,
                  errorCode: error?.code
                });

                if (error && error.code !== 'PGRST116') {
                  console.error('❌ Database query error:', error);
                  throw new Error('Failed to fetch user profile');
                }

                if (userProfile) {
                  console.log('✅ User profile found in user_table:', {
                    user_id: userProfile.user_id,
                    username: userProfile.username,
                    email: userProfile.email,
                    role: userProfile.role,
                    user_type: userProfile.user_type
                  });
                  
                  // Dispatch oauthSuccess with complete user_table data
                  dispatch(oauthSuccess({
                    user: userProfile, // Use entire profile object from user_table
                    token: session.access_token
                  }));
                  
                  console.log('🎉 User authenticated successfully - Redux updated');
                } else {
                  console.log('⚠️ User profile not found in user_table - creating new entry...');
                  
                  try {
                    // Create user_table entry for OAuth user
                    const fullName = session.user.user_metadata?.full_name || 
                                   session.user.user_metadata?.name || 
                                   'Google User';
                    
                    const { data: newUserProfile, error: insertError } = await supabase
                      .from('user_table')
                      .insert([
                        {
                          user_id: supabaseUserId,
                          username: fullName,
                          email: email,
                          role: 'customer',
                          user_type: 1,
                          password: '', // OAuth users don't need password
                          created_at: new Date().toISOString(),
                          updated_at: new Date().toISOString(),
                        }
                      ])
                      .select()
                      .single();

                    if (insertError) {
                      console.error('❌ Failed to create user_table entry:', insertError);
                      throw new Error('Failed to create user profile');
                    }

                    console.log('✅ Created new user_table entry:', {
                      user_id: newUserProfile.user_id,
                      username: newUserProfile.username,
                      email: newUserProfile.email
                    });

                    // Dispatch oauthSuccess with newly created profile
                    dispatch(oauthSuccess({
                      user: newUserProfile,
                      token: session.access_token
                    }));
                    
                    console.log('🎉 New user authenticated successfully - Redux updated');
                    
                  } catch (createError) {
                    console.error('❌ Failed to create user profile:', createError);
                    throw new Error('Could not create user profile in database');
                  }
                }
                
              } catch (error) {
                console.error('❌ Authentication processing failed:', error);
                // Sign out on error
                try {
                  await googleAuthService.signOut();
                  console.log('🚪 Signed out due to authentication error');
                } catch (signOutError) {
                  console.error('❌ Failed to sign out:', signOutError);
                }
              }
              
            } else if (event === 'SIGNED_OUT') {
              console.log('👋 User signed out - clearing Redux state...');
              dispatch({ type: 'auth/logout' });
            } else {
              console.log('ℹ️ Auth event processed:', event);
            }
          }

          return () => {
            console.log('🧹 Cleaning up auth handler...');
            subscription?.unsubscribe();
          };
        } catch (error) {
          console.error('❌ Failed to setup auth handler:', error);
          return () => {};
        }
      };

      let cleanup;
      setupAuthHandler().then(cleanupFn => {
        cleanup = cleanupFn;
      });
      
      return () => {
        if (cleanup) cleanup();
      };
    }, [dispatch]);

    // Start alarm polling when user is authenticated
    useEffect(() => {
      if (isAuthenticated && user?.user_id) {
        console.log('🔔 Starting alarm system for user:', user.user_id);
        NotificationService.startAlarmPolling(user.user_id);
        
        return () => {
          console.log('🔇 Stopping alarm system');
          NotificationService.stopAlarmPolling();
        };
      }
    }, [isAuthenticated, user?.user_id]);

    // Show loading while checking session
    if (loading) {
      return (
        <SafeAreaProvider>
          <PaperProvider theme={theme}>
            <EnhancedAppLoader 
              text="Loading Craveo..."
              subText="Preparing your delicious experience"
            />
          </PaperProvider>
        </SafeAreaProvider>
      );
    }

    console.log('🚦 Navigation decision:', { 
      isAuthenticated, 
      willShowMain: isAuthenticated,
      willShowAuth: !isAuthenticated 
    });

    return (
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {isAuthenticated ? (
            <Stack.Screen name="Main" component={AppNavigator} />
          ) : (
            <Stack.Screen name="Auth" component={AuthNavigator} />
          )}
        </Stack.Navigator>
        <StatusBar style="auto" />
        <OfflineNotification />
        <Toast />
      </NavigationContainer>
    );
  } catch (error) {
    console.error('🚨 AppContent Error:', error);
    throw error;
  }
};

export default function App() {
  console.log('🚀 App starting...');
  
  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <Provider store={store}>
          <PersistGate loading={<EnhancedAppLoader />} persistor={persistor}>
            <PaperProvider theme={theme}>
              <ToastProvider>
                <LoadingProvider>
                  <AlarmModalProvider>
                    <AppContent />
                  </AlarmModalProvider>
                </LoadingProvider>
              </ToastProvider>
            </PaperProvider>
          </PersistGate>
        </Provider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
