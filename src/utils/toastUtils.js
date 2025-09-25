import Toast from 'react-native-toast-message';
import NetInfo from '@react-native-community/netinfo';

// Toast utility functions
export const showToast = {
  success: (message, title = 'Success') => {
    Toast.show({
      type: 'success',
      text1: title,
      text2: message,
      position: 'top',
      topOffset: 60,
      visibilityTime: 3000,
    });
  },
  
  error: (message, title = 'Error') => {
    Toast.show({
      type: 'error',
      text1: title,
      text2: message,
      position: 'top',
      topOffset: 60,
      visibilityTime: 4000,
    });
  },
  
  info: (message, title = 'Info') => {
    Toast.show({
      type: 'info',
      text1: title,
      text2: message,
      position: 'top',
      topOffset: 60,
      visibilityTime: 3000,
    });
  },
  
  warning: (message, title = 'Warning') => {
    Toast.show({
      type: 'error', // Using error type for warning as react-native-toast-message doesn't have warning
      text1: title,
      text2: message,
      position: 'top',
      topOffset: 60,
      visibilityTime: 3500,
    });
  }
};

// Network utility functions
export const checkNetworkAndShowError = async (customMessage = null) => {
  try {
    const netInfo = await NetInfo.fetch();
    const isConnected = netInfo.isConnected && netInfo.isInternetReachable;
    
    if (!isConnected) {
      const message = customMessage || 'Please check your internet connection and try again';
      showToast.error(message, 'No Internet Connection');
      return false;
    }
    return true;
  } catch (error) {
    console.log('Network check error:', error);
    return true; // Assume connected if check fails
  }
};

// Function to determine if an error is network-related
export const isNetworkError = (error) => {
  if (typeof error === 'string') {
    return error.toLowerCase().includes('network') || 
           error.toLowerCase().includes('internet') ||
           error.toLowerCase().includes('connection') ||
           error.toLowerCase().includes('timeout') ||
           error.toLowerCase().includes('fetch');
  }
  
  if (error && error.message) {
    const message = error.message.toLowerCase();
    return message.includes('network') || 
           message.includes('internet') ||
           message.includes('connection') ||
           message.includes('timeout') ||
           message.includes('fetch') ||
           message.includes('cors') ||
           error.code === 'ERR_NETWORK' ||
           error.code === 'NETWORK_ERROR';
  }
  
  return false;
};

// Enhanced error handler that checks for network issues
export const handleError = async (error, fallbackMessage = 'An error occurred') => {
  console.log('Handling error:', error);
  
  // Check if it's a network error
  if (isNetworkError(error)) {
    const isConnected = await checkNetworkAndShowError();
    if (!isConnected) {
      return; // Network error toast already shown
    }
  }
  
  // Handle other types of errors
  let message = fallbackMessage;
  
  if (typeof error === 'string') {
    message = error;
  } else if (error && error.message) {
    message = error.message;
  }
  
  // Show appropriate error message
  showToast.error(message);
};