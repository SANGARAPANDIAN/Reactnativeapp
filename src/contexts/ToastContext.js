import React, { createContext, useContext, useState } from 'react';
import Toast from '../components/Toast';

const ToastContext = createContext();

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const [currentToast, setCurrentToast] = useState(null);

  const showToast = (message, type = 'success', duration = 3000) => {
    const newToast = {
      id: Date.now(),
      message,
      type,
      duration,
    };

    // If there's already a toast showing, queue it
    if (currentToast) {
      setToasts(prev => [...prev, newToast]);
    } else {
      setCurrentToast(newToast);
    }
  };

  const hideCurrentToast = () => {
    setCurrentToast(null);
    // Show next toast if any
    if (toasts.length > 0) {
      const nextToast = toasts[0];
      setToasts(prev => prev.slice(1));
      setTimeout(() => {
        setCurrentToast(nextToast);
      }, 100);
    }
  };

  const value = {
    showToast,
    showSuccess: (message, duration) => showToast(message, 'success', duration),
    showError: (message, duration) => showToast(message, 'error', duration),
    showWarning: (message, duration) => showToast(message, 'warning', duration),
    showInfo: (message, duration) => showToast(message, 'info', duration),
  };

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Toast
        visible={!!currentToast}
        message={currentToast?.message || ''}
        type={currentToast?.type || 'success'}
        duration={currentToast?.duration || 3000}
        onHide={hideCurrentToast}
      />
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

export default ToastContext;
