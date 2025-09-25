import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import * as Animatable from 'react-native-animatable';
import { colors, spacing } from '../constants/theme';

const { width } = Dimensions.get('window');

export const PremiumToast = ({ 
  visible, 
  message, 
  type = 'success', 
  duration = 3000, 
  onHide,
  position = 'top' 
}) => {
  const animationRef = useRef();

  useEffect(() => {
    if (visible) {
      animationRef.current?.animate('slideInDown', 500);
      const timer = setTimeout(() => {
        animationRef.current?.animate('slideOutUp', 500).then(() => {
          onHide && onHide();
        });
      }, duration);
      
      return () => clearTimeout(timer);
    }
  }, [visible, duration, onHide]);

  if (!visible) return null;

  return (
    <Animatable.View
      ref={animationRef}
      style={[
        styles.container,
        styles[position],
        styles[type]
      ]}
    >
      <View style={styles.content}>
        <Text style={[styles.message, styles[`${type}Text`]]}>
          {message}
        </Text>
      </View>
    </Animatable.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: theme.spacing.md,
    right: theme.spacing.md,
    zIndex: 1000,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  top: {
    top: 60,
  },
  bottom: {
    bottom: 100,
  },
  content: {
    padding: theme.spacing.md,
    alignItems: 'center',
  },
  message: {
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  success: {
    backgroundColor: theme.colors.success,
  },
  error: {
    backgroundColor: theme.colors.error,
  },
  info: {
    backgroundColor: theme.colors.primary,
  },
  warning: {
    backgroundColor: theme.colors.warning,
  },
  successText: {
    color: 'white',
  },
  errorText: {
    color: 'white',
  },
  infoText: {
    color: 'white',
  },
  warningText: {
    color: 'white',
  },
});
