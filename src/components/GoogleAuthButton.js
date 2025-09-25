import React, { useState } from 'react';
import { TouchableOpacity, Text, View, ActivityIndicator, Alert } from 'react-native';
import { useDispatch } from 'react-redux';
import { googleLogin } from '../redux/slices/authSlice';

const GoogleAuthButton = ({ style, textStyle, disabled = false }) => {
  const dispatch = useDispatch();
  const [loading, setLoading] = useState(false);
  const [method, setMethod] = useState(null); // Track which method is being used

  const handleGoogleLogin = async () => {
    if (loading || disabled) return;

    setLoading(true);
    setMethod('primary');

    try {
      console.log('🔐 Starting Google authentication from UI...');
      setMethod('primary');
      
      const result = await dispatch(googleLogin()).unwrap();
      
      console.log('✅ Google authentication completed:', {
        success: result.success,
        method: result.authMethod,
        email: result.user?.email,
        username: result.user?.username,
        userId: result.user?.user_id
      });

      // The auth state listener should handle navigation automatically
      console.log('🔄 Waiting for auth state to update navigation...');
      
      // Add a small delay to ensure Redux state updates
      setTimeout(() => {
        console.log('🎯 OAuth completed, navigation should occur automatically');
      }, 1000);
      
      // Show success message with method used
      Alert.alert(
        'Login Successful! 🎉',
        `Welcome ${result.user?.username || result.user?.email}!\n\nAuthentication method: ${result.authMethod === 'alternative' ? 'System Browser' : 'Integrated Browser'}\n\nRedirecting to main app...`,
        [{ text: 'Continue', style: 'default' }]
      );

    } catch (error) {
      console.error('❌ Google login UI error:', error);
      
      let errorMessage = 'Google Sign-In failed. Please try again.';
      
      if (error.message?.includes('cancelled')) {
        errorMessage = 'Sign-in was cancelled. Please try again.';
      } else if (error.message?.includes('domain')) {
        errorMessage = 'Only @sece.ac.in email addresses are allowed.';
      } else if (error.message?.includes('timeout')) {
        errorMessage = 'Sign-in timed out. Please ensure you complete the login process in the browser.';
      }

      Alert.alert(
        'Sign-In Failed',
        errorMessage,
        [
          { text: 'Try Again', style: 'default' },
          { text: 'Cancel', style: 'cancel' }
        ]
      );
    } finally {
      setLoading(false);
      setMethod(null);
    }
  };

  return (
    <TouchableOpacity
      style={[
        {
          backgroundColor: '#4285f4',
          paddingVertical: 12,
          paddingHorizontal: 24,
          borderRadius: 8,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: loading || disabled ? 0.7 : 1,
        },
        style,
      ]}
      onPress={handleGoogleLogin}
      disabled={loading || disabled}
    >
      {loading ? (
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <ActivityIndicator size="small" color="white" style={{ marginRight: 8 }} />
          <Text style={[{ color: 'white', fontSize: 16, fontWeight: '600' }, textStyle]}>
            {method === 'primary' ? 'Signing in...' : 'Please complete in browser...'}
          </Text>
        </View>
      ) : (
        <Text style={[{ color: 'white', fontSize: 16, fontWeight: '600' }, textStyle]}>
          🔐 Sign in with Google
        </Text>
      )}
    </TouchableOpacity>
  );
};

export default GoogleAuthButton;