import React from 'react';
import { View, StyleSheet } from 'react-native';
import { theme, spacing } from '../constants/theme';

const PremiumContainer = ({ children, style, padding = 'md', ...props }) => {
  return (
    <View style={[styles.container, { padding: spacing[padding] }, style]} {...props}>
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: theme.colors.background,
  },
});

export default PremiumContainer;
