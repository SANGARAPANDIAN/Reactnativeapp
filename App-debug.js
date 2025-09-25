import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { Provider } from 'react-redux';
import { Provider as PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useSelector } from 'react-redux';
import { View, Text, Button, StyleSheet } from 'react-native';

import store from './src/redux/store';
import AuthNavigator from './src/navigation/AuthNavigator';
import AppNavigator from './src/navigation/AppNavigator';
import { theme } from './src/constants/theme';
import ErrorBoundary from './src/components/ErrorBoundary';

const Stack = createStackNavigator();

// Simple debug screen to test if navigation works
const DebugScreen = () => {
  return (
    <View style={styles.debugContainer}>
      <Text style={styles.debugText}>🧪 Navigation Test</Text>
      <Text style={styles.debugSubtext}>Basic navigation is working!</Text>
    </View>
  );
};

const AppContent = () => {
  try {
    const { isAuthenticated } = useSelector(state => state.auth || {});
    
    console.log('🔐 Auth State:', { isAuthenticated });

    return (
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Debug" component={DebugScreen} />
          {isAuthenticated ? (
            <Stack.Screen name="Main" component={AppNavigator} />
          ) : (
            <Stack.Screen name="Auth" component={AuthNavigator} />
          )}
        </Stack.Navigator>
        <StatusBar style="auto" />
      </NavigationContainer>
    );
  } catch (error) {
    console.error('🚨 AppContent Error:', error);
    throw error;
  }
};

const styles = StyleSheet.create({
  debugContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f0f0f0',
    padding: 20,
  },
  debugText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  debugSubtext: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
});

export default function App() {
  console.log('🚀 App starting...');
  
  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <Provider store={store}>
          <PaperProvider theme={theme}>
            <AppContent />
          </PaperProvider>
        </Provider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
