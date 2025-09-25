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
} from 'react-native';
import {
  Text,
  TextInput,
  Button,
  Card,
  Title,
  ActivityIndicator,
  HelperText,
  Chip,
} from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import { authAPI } from '../services/api';
import { login, clearError } from '../redux/slices/authSlice';
import { colors, spacing, fontSize } from '../constants/theme';

const { width, height } = Dimensions.get('window');

const ModernSignupScreen = ({ navigation }) => {
  const [formData, setFormData] = useState({
    username: '',
    password: '',
    confirmPassword: '',
    role: 'customer',
  });
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const dispatch = useDispatch();
  const { isAuthenticated } = useSelector(state => state.auth);

  useEffect(() => {
    if (isAuthenticated) {
      navigation.replace('Main');
    }
  }, [isAuthenticated, navigation]);

  const validateForm = () => {
    const newErrors = {};

    if (!formData.username) {
      newErrors.username = 'Username is required';
    } else if (formData.username.length < 3) {
      newErrors.username = 'Username must be at least 3 characters';
    } else if (!/^[a-zA-Z0-9_]+$/.test(formData.username)) {
      newErrors.username = 'Username can only contain letters, numbers, and underscores';
    }

    if (!formData.password) {
      newErrors.password = 'Password is required';
    } else if (formData.password.length < 6) {
      newErrors.password = 'Password must be at least 6 characters';
    }

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = 'Please confirm your password';
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'Passwords do not match';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value,
    }));

    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({
        ...prev,
        [field]: '',
      }));
    }
  };

  const handleSignup = async () => {
    if (!validateForm()) {
      return;
    }

    try {
      setLoading(true);
      const response = await authAPI.signup({
        username: formData.username,
        password: formData.password,
        role: formData.role,
      });

      if (response.success) {
        Alert.alert(
          'Success!',
          'Account created successfully. You are now logged in.',
          [{ text: 'OK', onPress: () => navigation.replace('Main') }]
        );
        
        // Auto-login after successful signup
        dispatch(login({
          username: formData.username,
          password: formData.password,
        }));
      }
    } catch (error) {
      Alert.alert('Signup Failed', error.message || 'Failed to create account');
    } finally {
      setLoading(false);
    }
  };

  const navigateToLogin = () => {
    navigation.navigate('Login');
  };

  const roles = [
    { key: 'customer', label: 'Customer', icon: 'account' },
    { key: 'staff', label: 'Staff', icon: 'account-tie' },
  ];

  return (
    <KeyboardAvoidingView 
      style={styles.container} 
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar barStyle="light-content" backgroundColor="#00b894" />
      
      <LinearGradient
        colors={['#00b894', '#00cec9', '#74b9ff']}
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
                  name="account-plus" 
                  size={60} 
                  color="#fff" 
                />
              </View>
              <Title style={styles.appTitle}>Create Account</Title>
              <Text style={styles.subtitle}>
                Join our canteen community today
              </Text>
            </View>

            {/* Signup Form Card */}
            <Card style={styles.formCard} elevation={8}>
              <Card.Content style={styles.cardContent}>
                
                {/* Username Input */}
                <TextInput
                  label="Username"
                  value={formData.username}
                  onChangeText={(text) => handleInputChange('username', text)}
                  mode="outlined"
                  style={styles.input}
                  error={!!errors.username}
                  disabled={loading}
                  left={<TextInput.Icon icon="account" />}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Enter your username"
                />
                <HelperText type="error" visible={!!errors.username}>
                  {errors.username}
                </HelperText>

                {/* Role Selection */}
                <Text style={styles.sectionTitle}>Select Role</Text>
                <View style={styles.roleContainer}>
                  {roles.map((role) => (
                    <Chip
                      key={role.key}
                      selected={formData.role === role.key}
                      onPress={() => handleInputChange('role', role.key)}
                      style={[
                        styles.roleChip,
                        formData.role === role.key && styles.selectedRoleChip
                      ]}
                      textStyle={[
                        styles.roleChipText,
                        formData.role === role.key && styles.selectedRoleChipText
                      ]}
                      icon={role.icon}
                      disabled={loading}
                    >
                      {role.label}
                    </Chip>
                  ))}
                </View>

                {/* Password Input */}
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
                  placeholder="Enter your password"
                />
                <HelperText type="error" visible={!!errors.password}>
                  {errors.password}
                </HelperText>

                {/* Confirm Password Input */}
                <TextInput
                  label="Confirm Password"
                  value={formData.confirmPassword}
                  onChangeText={(text) => handleInputChange('confirmPassword', text)}
                  mode="outlined"
                  secureTextEntry={!showConfirmPassword}
                  style={styles.input}
                  error={!!errors.confirmPassword}
                  disabled={loading}
                  left={<TextInput.Icon icon="lock-check" />}
                  right={
                    <TextInput.Icon
                      icon={showConfirmPassword ? 'eye-off' : 'eye'}
                      onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                    />
                  }
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Confirm your password"
                />
                <HelperText type="error" visible={!!errors.confirmPassword}>
                  {errors.confirmPassword}
                </HelperText>

                {/* Terms and Conditions */}
                <View style={styles.termsContainer}>
                  <Text style={styles.termsText}>
                    By signing up, you agree to our Terms of Service and Privacy Policy
                  </Text>
                </View>

                {/* Signup Button */}
                <Button
                  mode="contained"
                  onPress={handleSignup}
                  style={styles.signupButton}
                  labelStyle={styles.signupButtonLabel}
                  disabled={loading}
                  loading={loading}
                  contentStyle={{ height: 50 }}
                >
                  {loading ? 'Creating Account...' : 'Create Account'}
                </Button>

                {/* Login Link */}
                <View style={styles.loginContainer}>
                  <Text style={styles.loginText}>Already have an account?</Text>
                  <Button
                    mode="text"
                    onPress={navigateToLogin}
                    style={styles.loginButton}
                    disabled={loading}
                  >
                    Sign In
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
  input: {
    marginBottom: spacing.xs,
    backgroundColor: '#f8f9fa',
  },
  sectionTitle: {
    fontSize: fontSize.md,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  roleContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: spacing.lg,
  },
  roleChip: {
    backgroundColor: '#f1f3f4',
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  selectedRoleChip: {
    backgroundColor: colors.primary,
  },
  roleChipText: {
    color: colors.text,
  },
  selectedRoleChipText: {
    color: '#fff',
    fontWeight: '600',
  },
  termsContainer: {
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  termsText: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 16,
  },
  signupButton: {
    marginTop: spacing.sm,
    backgroundColor: '#00b894',
    borderRadius: 25,
  },
  signupButtonLabel: {
    fontSize: fontSize.md,
    fontWeight: 'bold',
  },
  loginContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  loginText: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
  },
  loginButton: {
    marginLeft: -spacing.xs,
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

export default ModernSignupScreen;
