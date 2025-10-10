import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Animated, Dimensions } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { Ionicons } from '@expo/vector-icons';

const { width } = Dimensions.get('window');

const OfflineNotification = () => {
  const [isConnected, setIsConnected] = useState(true);
  const [previouslyOffline, setPreviouslyOffline] = useState(false);
  const [showBackOnline, setShowBackOnline] = useState(false);
  const [slideAnim] = useState(new Animated.Value(-60));

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener(state => {
      const connected = state.isConnected && state.isInternetReachable;
      
      // If we were offline and now we're connected, show "back online" message
      if (!isConnected && connected && previouslyOffline) {
        setShowBackOnline(true);
        setIsConnected(connected);
        
        // Show green "back online" message
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }).start();
        
        // Auto-hide after 3 seconds
        setTimeout(() => {
          Animated.timing(slideAnim, {
            toValue: -60,
            duration: 300,
            useNativeDriver: true,
          }).start(() => {
            setShowBackOnline(false);
            setPreviouslyOffline(false);
          });
        }, 3000);
        
      } else if (!connected) {
        // Going offline
        setIsConnected(connected);
        setShowBackOnline(false);
        setPreviouslyOffline(true);
        
        // Slide down when offline
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }).start();
        
      } else if (connected && !showBackOnline) {
        // Already online or initial connection
        setIsConnected(connected);
        
        // Slide up when back online (for offline message)
        Animated.timing(slideAnim, {
          toValue: -60,
          duration: 300,
          useNativeDriver: true,
        }).start();
      }
    });

    return () => unsubscribe();
  }, [slideAnim, isConnected, previouslyOffline, showBackOnline]);

  // Determine which message and style to show
  const getNotificationConfig = () => {
    if (showBackOnline) {
      return {
        backgroundColor: '#4CAF50', // Green
        icon: 'checkmark-circle-outline',
        text: 'You are back online',
        textColor: '#fff'
      };
    } else if (!isConnected) {
      return {
        backgroundColor: '#ff6b6b', // Red
        icon: 'wifi-outline',
        text: 'You are offline',
        textColor: '#fff'
      };
    }
    return null;
  };

  const config = getNotificationConfig();
  
  // Don't render if connected and not showing back online message
  if (!config) return null;

  return (
    <Animated.View 
      style={[
        styles.container, 
        { 
          backgroundColor: config.backgroundColor,
          transform: [{ translateY: slideAnim }] 
        }
      ]}
    >
      <View style={styles.content}>
        <Ionicons name={config.icon} size={18} color={config.textColor} />
        <Text style={[styles.text, { color: config.textColor }]}>
          {config.text}
        </Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 40, // Account for status bar
    paddingBottom: 8,
    paddingHorizontal: 16,
    zIndex: 9999,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },
});

export default OfflineNotification;