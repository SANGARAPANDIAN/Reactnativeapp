import axios from 'axios';
import { API_BASE_URL, APP_CONFIG } from '../constants/config';

// Create axios instance
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: APP_CONFIG.DEFAULT_TIMEOUT,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
apiClient.interceptors.request.use(
  (config) => {
    // Get token from AsyncStorage or Redux store
    // For now, we'll assume it's passed in the request
    const token = config.token || null;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle common errors
apiClient.interceptors.response.use(
  (response) => {
    return response.data;
  },
  (error) => {
    if (error.response) {
      // Server responded with error status
      const { status, data } = error.response;
      switch (status) {
        case 401:
          // Handle unauthorized access
          // You might want to dispatch a logout action here
          break;
        case 403:
          // Handle forbidden access
          break;
        case 500:
          // Handle server error
          break;
        default:
          break;
      }
      return Promise.reject(data || { message: 'An error occurred' });
    } else if (error.request) {
      // Network error
      return Promise.reject({ message: 'Network error. Please check your connection.' });
    } else {
      return Promise.reject({ message: 'An unexpected error occurred' });
    }
  }
);

export default apiClient;
