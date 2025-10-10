import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Dimensions,
  StatusBar,
  Image,
  TouchableOpacity,
} from 'react-native';
import {
  Text,
  TextInput,
  Button,
  Card,
  Title,
  ActivityIndicator,
  HelperText,
  IconButton,
} from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { login, clearError } from '../redux/slices/authSlice';
import { authAPI } from '../services/api';
import { isValidCollegeEmail, isValidEmail } from '../utils/helpers';
import { colors, spacing, fontSize } from '../constants/theme';
import { googleAuthService } from '../services/googleAuthService';
import { Divider } from 'react-native-paper';

const { width, height } = Dimensions.get('window');

const ModernLoginScreen = ({ navigation }) => {
  const [formData, setFormData] = useState({
    username: '',
    password: '',
  });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  
  // Missing state variables (OTP and login mode)
  const [loginMode, setLoginMode] = useState('username'); // 'username' or 'otp'
  const [otp, setOtp] = useState('');
  const [otpStep, setOtpStep] = useState(1); // 1 = enter username, 2 = enter OTP
  
  // Google Auth state
  const [googleLoading, setGoogleLoading] = useState(false);

  const dispatch = useDispatch();
  const { loading, error, isAuthenticated } = useSelector(state => state.auth);

  useEffect(() => {
    if (isAuthenticated) {
      navigation.replace('Main');
    }
  }, [isAuthenticated, navigation]);

  useEffect(() => {
    if (error) {
      Alert.alert('Login Failed', error);
      dispatch(clearError());
    }
  }, [error, dispatch]);

  const validateForm = () => {
    const newErrors = {};

    if (!formData.username) {
      newErrors.username = 'Email/Username is required';
    } else if (formData.username.includes('@')) {
      // College email validation for customers
      if (!isValidCollegeEmail(formData.username)) {
        newErrors.username = 'Please enter a valid SECE college email (@sece.ac.in)';
      }
    } else if (formData.username.length < 3) {
      // Allow admin, cashier1, cashier2 usernames
      if (!['admin', 'cashier1', 'cashier2'].includes(formData.username)) {
        newErrors.username = 'Use admin/cashier1/cashier2 for staff or college email for students';
      }
    }

    if (loginMode === 'username') {
      if (!formData.password) {
        newErrors.password = 'Password is required';
      } else if (formData.password.length < 4) {
        newErrors.password = 'Password must be at least 4 characters';
      }
    }

    if (loginMode === 'otp' && otpStep === 2) {
      if (!otp) {
        newErrors.otp = 'OTP is required';
      } else if (otp.length < 4) {
        newErrors.otp = 'Please enter a valid OTP';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInputChange = (field, value) => {
    if (field === 'otp') {
      setOtp(value);
    } else {
      setFormData(prev => ({
        ...prev,
        [field]: value,
      }));
    }

    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({
        ...prev,
        [field]: '',
      }));
    }
  };

  const handleLogin = async () => {
    console.log('🔑 HandleLogin called with formData:', formData);
    console.log('🔑 Login mode:', loginMode);
    console.log('🔑 OTP step:', otpStep);
    
    if (!validateForm()) {
      console.log('❌ Form validation failed');
      return;
    }

    try {
      if (loginMode === 'username') {
        console.log('🚀 Dispatching login with:', { 
          username: formData.username, 
          password: formData.password ? 'PROVIDED' : 'NOT PROVIDED' 
        });
        
        // Add a small delay to show loading state
        await new Promise(resolve => setTimeout(resolve, 100));
        
        dispatch(login(formData));
      } else if (loginMode === 'otp') {
        if (otpStep === 1) {
          // Send OTP
          console.log('📨 Sending OTP to:', formData.username);
          const response = await authAPI.sendOTP(formData.username);
          if (response.success) {
            setOtpStep(2);
            Alert.alert('Success', 'OTP sent successfully!');
          }
        } else {
          // Verify OTP
          console.log('🔐 Verifying OTP for:', formData.username);
          const response = await authAPI.verifyOTP(formData.username, otp);
          if (response.success) {
            dispatch(login({ username: formData.username, password: 'demo123' }));
          }
        }
      }
    } catch (error) {
      console.log('💥 HandleLogin error:', error);
      Alert.alert('Error', error.message || 'Login failed');
    }
  };

  const switchLoginMode = () => {
    setLoginMode(loginMode === 'username' ? 'otp' : 'username');
    setOtpStep(1);
    setOtp('');
    setErrors({});
  };

  const handleBackToUsername = () => {
    setOtpStep(1);
    setOtp('');
    setErrors({});
  };

  const getButtonText = () => {
    if (loginMode === 'username') return 'Sign In';
    if (loginMode === 'otp' && otpStep === 1) return 'Send OTP';
    return 'Verify OTP';
  };

  // Google Sign-In functionality
  const handleGoogleSignIn = async () => {
    try {
      setGoogleLoading(true);
      console.log('🚀 Starting Google Sign-In...');
      
      // Initiate Google Sign-In
      const authResult = await googleAuthService.signInWithGoogle();
      
      if (authResult) {
        // Handle the auth session
        const sessionResult = await googleAuthService.handleAuthSession();
        
        if (sessionResult && sessionResult.success) {
          console.log('✅ Google Sign-In successful:', sessionResult.user.email);
          
          // Extract user data
          const userData = googleAuthService.extractUserData(sessionResult.user);
          
          // Dispatch login with Google user data
          dispatch(login({
            username: userData.fullName,
            email: userData.email,
            provider: 'google',
            google_auth: true,
          }));
          
          Alert.alert('Success', `Welcome ${userData.fullName}!`);
        }
      }
      
    } catch (error) {
      console.error('❌ Google Sign-In error:', error);
      Alert.alert(
        'Google Sign-In Failed', 
        error.message || 'Please try again or use regular login'
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView 
      style={styles.container} 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar barStyle="light-content" backgroundColor="#667eea" />
      
      <LinearGradient
        colors={['#667eea', '#764ba2']}
        style={styles.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <SafeAreaView style={styles.safeArea}>
          <ScrollView 
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Header Section */}
            <View style={styles.header}>
              <View style={styles.logoContainer}>
                <MaterialCommunityIcons 
                  name="food-fork-drink" 
                  size={60} 
                  color="#fff" 
                />
              </View>
              <Title style={styles.appTitle}>Canteen App</Title>
              <Text style={styles.subtitle}>
                {loginMode === 'username' ? 'Sign in to your account' : 'Login with OTP'}
              </Text>
            </View>

            {/* Login Form Card */}
            <Card style={styles.formCard} elevation={8}>
              <Card.Content style={styles.cardContent}>
                
                {/* Login Mode Toggle */}
                <View style={styles.toggleContainer}>
                  <Button
                    mode={loginMode === 'username' ? 'contained' : 'outlined'}
                    onPress={() => setLoginMode('username')}
                    style={[styles.toggleButton, { marginRight: 8 }]}
                    compact
                    disabled={loading}
                  >
                    Password
                  </Button>
                  <Button
                    mode={loginMode === 'otp' ? 'contained' : 'outlined'}
                    onPress={() => setLoginMode('otp')}
                    style={styles.toggleButton}
                    compact
                    disabled={loading}
                  >
                    OTP
                  </Button>
                </View>

                {/* Email/Username Input */}
                <TextInput
                  label="Email or Username"
                  value={formData.username}
                  onChangeText={(text) => handleInputChange('username', text)}
                  mode="outlined"
                  style={styles.input}
                  error={!!errors.username}
                  disabled={loading || (loginMode === 'otp' && otpStep === 2)}
                  left={<TextInput.Icon icon="account" />}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Enter your email or username"
                  keyboardType="email-address"
                />
                <HelperText type="info" visible={!errors.username && formData.username === ''}>
                  Use your email or username to login
                </HelperText>
                <HelperText type="error" visible={!!errors.username}>
                  {errors.username}
                </HelperText>

                {/* Password Input (Username Mode) */}
                {loginMode === 'username' && (
                  <>
                    <TextInput
                      label="Password"
                      value={formData.password}
                      onChangeText={(text) => handleInputChange('password', text)}
                      mode="outlined"
                      secureTextEntry={!showPassword}
                      style={styles.input}
                      error={!!errors.password}
                      disabled={loading}
                      left={<TextInput.Icon icon="lock" />}
                      right={
                        <TextInput.Icon
                          icon={showPassword ? 'eye-off' : 'eye'}
                          onPress={() => setShowPassword(!showPassword)}
                        />
                      }
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    <HelperText type="error" visible={!!errors.password}>
                      {errors.password}
                    </HelperText>
                  </>
                )}

                {/* OTP Input (OTP Mode - Step 2) */}
                {loginMode === 'otp' && otpStep === 2 && (
                  <>
                    <TextInput
                      label="Enter OTP"
                      value={otp}
                      onChangeText={(text) => handleInputChange('otp', text)}
                      mode="outlined"
                      style={styles.input}
                      error={!!errors.otp}
                      disabled={loading}
                      left={<TextInput.Icon icon="key" />}
                      keyboardType="numeric"
                      maxLength={6}
                    />
                    <HelperText type="error" visible={!!errors.otp}>
                      {errors.otp}
                    </HelperText>
                    
                    <Button
                      mode="text"
                      onPress={handleBackToUsername}
                      style={styles.backButton}
                      disabled={loading}
                    >
                      Back to Username
                    </Button>
                  </>
                )}

                {/* Login Button */}
                <Button
                  mode="contained"
                  onPress={handleLogin}
                  style={styles.loginButton}
                  labelStyle={styles.loginButtonLabel}
                  disabled={loading}
                  loading={loading}
                  contentStyle={{ height: 50 }}
                >
                  {loading ? 'Please wait...' : getButtonText()}
                </Button>

                {/* Google Sign-In Button */}
                <Button
                  mode="outlined"
                  onPress={handleGoogleSignIn}
                  style={[styles.googleButton, { marginTop: spacing.md }]}
                  labelStyle={styles.googleButtonLabel}
                  disabled={loading || googleLoading}
                  loading={googleLoading}
                  contentStyle={{ height: 50 }}
                  icon={() => (
                    <MaterialCommunityIcons 
                      name="google" 
                      size={20} 
                      color={colors.primary} 
                    />
                  )}
                >
                  {googleLoading ? 'Signing in...' : 'Sign in with Google (@sece.ac.in)'}
                </Button>

                {/* Divider and Alternative Login */}
                <View style={styles.dividerContainer}>
                  <Divider style={styles.divider} />
                  <Text style={styles.dividerText}>OR</Text>
                  <Divider style={styles.divider} />
                </View>

                <Button
                  mode="outlined"
                  onPress={switchLoginMode}
                  style={styles.alternativeButton}
                  disabled={loading}
                >
                  {loginMode === 'username' ? 'Login with OTP' : 'Login with Password'}
                </Button>

                {/* Create Account Link */}
                <View style={styles.signupContainer}>
                  <Text style={styles.signupText}>Don't have an account?</Text>
                  <Button
                    mode="text"
                    onPress={() => navigation.navigate('Signup')}
                    disabled={loading}
                    labelStyle={styles.signupButtonLabel}
                  >
                    Create Account
                  </Button>
                </View>
              </Card.Content>
            </Card>

            {/* Footer */}
            <View style={styles.footer}>
              <Text style={styles.footerText}>
                © 2024 Canteen App. All rights reserved.
              </Text>
            </View>
          </ScrollView>
        </SafeAreaView>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  gradient: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    minHeight: height - 100,
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  logoContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  appTitle: {
    fontSize: fontSize.xxl,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: spacing.xs,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 1, height: 2 },
    textShadowRadius: 4,
  },
  subtitle: {
    fontSize: fontSize.md,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
  },
  formCard: {
    marginHorizontal: spacing.xs,
    borderRadius: 20,
    backgroundColor: '#fff',
  },
  cardContent: {
    padding: spacing.lg,
  },
  toggleContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  toggleButton: {
    flex: 1,
  },
  input: {
    marginBottom: spacing.xs,
    backgroundColor: '#f8f9fa',
  },
  loginButton: {
    marginTop: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: 25,
  },
  loginButtonLabel: {
    fontSize: fontSize.md,
    fontWeight: 'bold',
  },
  googleButton: {
    borderRadius: 25,
    borderColor: colors.primary,
    borderWidth: 1,
  },
  googleButtonLabel: {
    fontSize: fontSize.sm,
    color: colors.primary,
    fontWeight: '600',
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.lg,
  },
  divider: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    marginHorizontal: spacing.md,
    color: colors.textSecondary,
    fontSize: fontSize.sm,
  },
  alternativeButton: {
    borderRadius: 25,
  },
  backButton: {
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
  },
  signupContainer: {
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  signupText: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    marginBottom: spacing.xs,
  },
  signupButtonLabel: {
    color: '#6c5ce7',
    fontWeight: 'bold',
  },
  contactText: {
    color: colors.textSecondary,
    fontSize: fontSize.xs,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  footer: {
    alignItems: 'center',
    marginTop: spacing.xl,
    marginBottom: spacing.lg,
  },
  footerText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: fontSize.xs,
  },
});

export default ModernLoginScreen;
