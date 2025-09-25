import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import {
  Text,
  TextInput,
  Button,
  Card,
  Title,
  Paragraph,
  ActivityIndicator,
} from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';

import { loginStart, loginSuccess, loginFailure, googleLogin } from '../redux/slices/authSlice';
import { authAPI } from '../services/api';
import { isValidStudentId, isValidOTP } from '../utils/helpers';
import { colors, spacing, fontSize } from '../constants/theme';

// Configure WebBrowser for authentication redirects
WebBrowser.maybeCompleteAuthSession();

const LoginScreen = () => {
  const [studentId, setStudentId] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState('studentId'); // 'studentId' or 'otp'
  const [errors, setErrors] = useState({});

  const dispatch = useDispatch();
  const { loading, error } = useSelector(state => state.auth);

  const validateStudentId = () => {
    const newErrors = {};
    
    if (!studentId.trim()) {
      newErrors.studentId = 'Student ID is required';
    } else if (!isValidStudentId(studentId.trim())) {
      newErrors.studentId = 'Please enter a valid Student ID (6-12 characters)';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateOTP = () => {
    const newErrors = {};
    
    if (!otp.trim()) {
      newErrors.otp = 'OTP is required';
    } else if (!isValidOTP(otp.trim())) {
      newErrors.otp = 'Please enter a valid OTP (4-6 digits)';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSendOTP = async () => {
    if (!validateStudentId()) return;

    try {
      dispatch(loginStart());
      const response = await authAPI.login(studentId.trim());
      
      if (response.success) {
        setStep('otp');
        Alert.alert('Success', 'OTP sent to your registered email/phone');
      } else {
        dispatch(loginFailure(response.message || 'Failed to send OTP'));
      }
    } catch (error) {
      dispatch(loginFailure(error.message || 'Failed to send OTP'));
    }
  };

  const handleVerifyOTP = async () => {
    if (!validateOTP()) return;

    try {
      dispatch(loginStart());
      const response = await authAPI.verifyOTP(studentId.trim(), otp.trim());
      
      if (response.success) {
        dispatch(loginSuccess({
          user: response.user,
          token: response.token,
        }));
      } else {
        dispatch(loginFailure(response.message || 'Invalid OTP'));
      }
    } catch (error) {
      dispatch(loginFailure(error.message || 'Invalid OTP'));
    }
  };

  const handleBackToStudentId = () => {
    setStep('studentId');
    setOtp('');
    setErrors({});
  };

  const handleGoogleLogin = async () => {
    try {
      dispatch(loginStart());
      console.log('🚀 Starting Google Sign-In...');
      
      const result = await dispatch(googleLogin()).unwrap();
      
      if (result.success) {
        console.log('✅ Google login successful:', result.user.username);
        // Navigation will be handled by the auth state change
      } else {
        console.error('❌ Google login failed:', result.error);
        dispatch(loginFailure(result.error || 'Google Sign-In failed'));
      }
    } catch (error) {
      console.error('❌ Google login error:', error);
      dispatch(loginFailure(error.message || 'Google Sign-In failed'));
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView contentContainerStyle={styles.scrollContainer}>
          <View style={styles.content}>
            <View style={styles.header}>
              <Title style={styles.title}>Canteen App</Title>
              <Paragraph style={styles.subtitle}>
                Order your favorite food from the college canteen
              </Paragraph>
            </View>

            <Card style={styles.card}>
              <Card.Content>
                {step === 'studentId' ? (
                  <>
                    <Text style={styles.cardTitle}>Login with Student ID</Text>
                    <TextInput
                      label="Student ID"
                      value={studentId}
                      onChangeText={setStudentId}
                      mode="outlined"
                      style={styles.input}
                      error={!!errors.studentId}
                      autoCapitalize="characters"
                      autoComplete="username"
                    />
                    {errors.studentId && (
                      <Text style={styles.errorText}>{errors.studentId}</Text>
                    )}
                    
                    <Button
                      mode="contained"
                      onPress={handleSendOTP}
                      loading={loading}
                      disabled={loading}
                      style={styles.button}
                    >
                      Send OTP
                    </Button>

                    {/* Google Sign-In Button */}
                    <View style={styles.divider}>
                      <Text style={styles.dividerText}>OR</Text>
                    </View>

                    <Button
                      mode="outlined"
                      onPress={handleGoogleLogin}
                      loading={loading}
                      disabled={loading}
                      style={styles.googleButton}
                      icon="google"
                    >
                      Sign in with Google (@sece.ac.in only)
                    </Button>
                  </>
                ) : (
                  <>
                    <Text style={styles.cardTitle}>Enter OTP</Text>
                    <Paragraph style={styles.otpInfo}>
                      OTP has been sent to your registered email/phone
                    </Paragraph>
                    
                    <TextInput
                      label="Enter OTP"
                      value={otp}
                      onChangeText={setOtp}
                      mode="outlined"
                      style={styles.input}
                      error={!!errors.otp}
                      keyboardType="numeric"
                      maxLength={6}
                      autoComplete="sms-otp"
                    />
                    {errors.otp && (
                      <Text style={styles.errorText}>{errors.otp}</Text>
                    )}
                    
                    <Button
                      mode="contained"
                      onPress={handleVerifyOTP}
                      loading={loading}
                      disabled={loading}
                      style={styles.button}
                    >
                      Verify OTP
                    </Button>
                    
                    <Button
                      mode="outlined"
                      onPress={handleBackToStudentId}
                      disabled={loading}
                      style={styles.backButton}
                    >
                      Back to Student ID
                    </Button>
                  </>
                )}
              </Card.Content>
            </Card>

            {error && (
              <Card style={[styles.card, styles.errorCard]}>
                <Card.Content>
                  <Text style={styles.errorText}>{error}</Text>
                </Card.Content>
              </Card>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.md,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  title: {
    fontSize: fontSize.xxxl,
    fontWeight: 'bold',
    color: colors.primary,
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  card: {
    marginVertical: spacing.md,
  },
  cardTitle: {
    fontSize: fontSize.lg,
    fontWeight: 'bold',
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  input: {
    marginBottom: spacing.sm,
  },
  button: {
    marginTop: spacing.md,
    paddingVertical: spacing.xs,
  },
  backButton: {
    marginTop: spacing.sm,
  },
  errorCard: {
    backgroundColor: colors.error + '10',
    borderColor: colors.error,
    borderWidth: 1,
  },
  errorText: {
    color: colors.error,
    fontSize: fontSize.sm,
    marginTop: spacing.xs,
  },
  otpInfo: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.md,
  },
  dividerText: {
    flex: 1,
    textAlign: 'center',
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.sm,
  },
  googleButton: {
    marginTop: spacing.sm,
    paddingVertical: spacing.xs,
    borderColor: '#4285F4',
    borderWidth: 1,
  },
});

export default LoginScreen;
