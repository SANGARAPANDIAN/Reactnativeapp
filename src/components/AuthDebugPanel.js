import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useSelector, useDispatch } from 'react-redux';
import { restoreSession } from '../redux/slices/authSlice';

const AuthDebugPanel = ({ visible = true }) => {
  const dispatch = useDispatch();
  const { isAuthenticated, user, loading, error, token } = useSelector(state => state.auth);

  if (!visible) return null;

  const handleRefreshSession = () => {
    console.log('🔄 Manual session refresh triggered');
    dispatch(restoreSession());
  };

  return (
    <View style={{
      position: 'absolute',
      top: 50,
      right: 10,
      backgroundColor: 'rgba(0,0,0,0.8)',
      padding: 10,
      borderRadius: 5,
      maxWidth: 200,
      zIndex: 1000
    }}>
      <Text style={{ color: 'white', fontWeight: 'bold', marginBottom: 5 }}>
        Auth Debug Panel
      </Text>
      
      <Text style={{ color: 'white', fontSize: 12 }}>
        Authenticated: {isAuthenticated ? '✅' : '❌'}
      </Text>
      
      <Text style={{ color: 'white', fontSize: 12 }}>
        Loading: {loading ? '⏳' : '✅'}
      </Text>
      
      <Text style={{ color: 'white', fontSize: 12 }}>
        User: {user?.username || 'None'}
      </Text>
      
      <Text style={{ color: 'white', fontSize: 12 }}>
        User ID: {user?.user_id || 'None'}
      </Text>
      
      <Text style={{ color: 'white', fontSize: 12 }}>
        Token: {token ? '✅' : '❌'}
      </Text>
      
      {error && (
        <Text style={{ color: 'red', fontSize: 12 }}>
          Error: {error}
        </Text>
      )}
      
      <TouchableOpacity
        style={{
          backgroundColor: '#4285f4',
          padding: 5,
          borderRadius: 3,
          marginTop: 5
        }}
        onPress={handleRefreshSession}
      >
        <Text style={{ color: 'white', fontSize: 10 }}>
          Refresh Session
        </Text>
      </TouchableOpacity>
    </View>
  );
};

export default AuthDebugPanel;