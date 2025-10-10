import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { CameraView, Camera } from 'expo-camera';
import {
  Text,
  Button,
  Card,
  Title,
  IconButton,
} from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { qrAPI } from '../services';
import BottomNavigation from '../components/BottomNavigation';
import FoodActivityIndicator from '../components/FoodActivityIndicator';
import { EnhancedQRLoader } from '../components/EnhancedLoaders';
import { colors, spacing, fontSize } from '../constants/theme';

const QRScannerScreen = ({ navigation }) => {
  const [hasPermission, setHasPermission] = useState(null);
  const [scanned, setScanned] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);

  const { token, user, isAuthenticated } = useSelector(state => state.auth);
  const ordersState = useSelector(state => state.orders || {});

  // Helper function to check if order is from today
  const isOrderFromToday = (orderDate) => {
    const today = new Date();
    const orderDateObj = new Date(orderDate);
    
    return today.getFullYear() === orderDateObj.getFullYear() &&
           today.getMonth() === orderDateObj.getMonth() &&
           today.getDate() === orderDateObj.getDate();
  };

  // Filter orders for printing: only successful non-COD payments, CONFIRMED orders only, and from today
  const allOrders = [
    ...(ordersState.pendingOrders || [])
    // Only include pendingOrders (which contains CONFIRMED orders), not completedOrders
  ].filter(order => {
    // Only include orders from today
    const isFromToday = isOrderFromToday(order.created_at);
    
    // Only include orders with successful payment (NOT COD)
    const hasSuccessfulPayment = order.payment_status === 'success' && order.COD !== true;
    
    // Only include CONFIRMED orders (ready for printing, not yet completed)
    const isConfirmed = order.order_status === 'CONFIRMED';
    
    // Exclude failed payments
    const notFailed = order.payment_status !== 'failed' && order.payment_status !== 'failed_stock_released';
    
    // Log filtering decisions for debugging
    if (!isFromToday) {
      console.log('🚫 Excluding order due to date:', {
        order_id: order.order_id,
        created_at: order.created_at,
        reason: 'Order not from today'
      });
    }
    
    if (!hasSuccessfulPayment) {
      console.log('🚫 Excluding order due to payment status:', {
        order_id: order.order_id,
        payment_status: order.payment_status,
        COD: order.COD,
        reason: order.COD === true ? 'COD orders not allowed' : 'Payment not successful'
      });
    }
    
    if (!isConfirmed) {
      console.log('🚫 Excluding order due to order status:', {
        order_id: order.order_id,
        order_status: order.order_status,
        reason: 'Only CONFIRMED orders can be printed (not PENDING or COMPLETED)'
      });
    }
    
    if (!notFailed) {
      console.log('🚫 Excluding order due to failed payment:', {
        order_id: order.order_id,
        payment_status: order.payment_status
      });
    }
    
    return isFromToday && hasSuccessfulPayment && isConfirmed && notFailed;
  });

  console.log('📄 Filtered orders for printing:', {
    totalPendingOrders: (ordersState.pendingOrders || []).length,
    filteredOrders: allOrders.length,
    printableOrders: allOrders.map(o => ({
      id: o.order_id,
      status: o.order_status,
      payment: o.payment_status,
      COD: o.COD,
      created_at: o.created_at
    }))
  });

  useEffect(() => {
    getCameraPermissions();
  }, []);

  const getCameraPermissions = async () => {
    const { status } = await Camera.requestCameraPermissionsAsync();
    setHasPermission(status === 'granted');
  };

  const handleBarCodeScanned = async ({ type, data }) => {
    if (scanned) return;
    setScanned(true);

    console.log('📱 QR Code Scanned:', { type, data });

    try {
      // Parse QR code data
      const qrData = JSON.parse(data);
      console.log('🔍 Parsed QR Data:', qrData);

      // Validate QR code structure
      if (!qrData.kiosk_id || !qrData.type) {
        throw new Error('Invalid QR code: Missing required fields (kiosk_id, type)');
      }

      if (qrData.type !== 'bill_print') {
        throw new Error(`Invalid QR code type: Expected 'bill_print', got '${qrData.type}'`);
      }

      // Show loading feedback
      Toast.show({
        type: 'info',
        text1: 'Processing Request',
        text2: `Sending your bill to ${qrData.kiosk_id}...`,
        position: 'top',
        visibilityTime: 2000,
      });

      // Get user data from Redux
      const userOrders = allOrders || [];
      const currentUser = user;

      // Debug user data structure
      console.log('🔍 Debug user data:', {
        user: currentUser,
        userKeys: currentUser ? Object.keys(currentUser) : 'No user',
        isAuthenticated: isAuthenticated,
        token: !!token
      });

      if (!currentUser) {
        throw new Error('User not logged in - no user data in Redux state');
      }

      // Check for different possible user ID fields
      const userId = currentUser.id || currentUser.user_id || currentUser.userId || currentUser.ID;
      
      if (!userId) {
        throw new Error(`User data missing ID field. Available fields: ${Object.keys(currentUser).join(', ')}`);
      }

      if (!userOrders || userOrders.length === 0) {
        throw new Error('No orders available for processing. Only orders with successful payment from today can be sent to the kiosk.');
      }

      console.log('📋 Processing orders:', {
        userCount: userOrders.length,
        userId: userId,
        kioskId: qrData.kiosk_id,
        userFields: Object.keys(currentUser)
      });

      // Call the QR scan API with detailed logging and user data
      const result = await qrAPI.scanQR(qrData, token, {
        user_id: userId,
        username: currentUser.username || currentUser.name,
        role: currentUser.role || 'customer',
        // Include all user fields for debugging
        ...currentUser
      });
      
      console.log('✅ QR Scan Result:', result);

      if (result && result.success) {
        // Success feedback
        Toast.show({
          type: 'success',
          text1: 'Bill Sent Successfully!',
          text2: `Your bill has been sent to ${qrData.kiosk_id} for printing`,
          position: 'top',
          visibilityTime: 4000,
        });

        // Navigate back after successful scan
        setTimeout(() => {
          if (navigation && navigation.goBack) {
            navigation.goBack();
          }
        }, 2000);
      } else {
        // Handle API failure with detailed error message
        const errorMsg = result?.message || result?.error || 'Unable to send your bill at this time';
        console.error('❌ QR Scan API failed:', errorMsg);
        
        Toast.show({
          type: 'error',
          text1: 'Request Failed',
          text2: `${errorMsg}`,
          position: 'top',
          visibilityTime: 6000,
        });
      }

    } catch (error) {
      console.error('❌ QR Scanner Error:', error);
      
      let errorMessage;
      
      if (error.message) {
        // Use the full error message for better debugging
        errorMessage = error.message;
      } else if (typeof error === 'string') {
        errorMessage = error;
      } else {
        errorMessage = 'Unable to send your bill at this time. Please try again.';
      }

      // Show detailed error message with specific handling for duplicates
      let toastType = 'info';
      let toastTitle = 'Cannot Send Bill';
      
      if (errorMessage.includes('Duplicate print job') || errorMessage.includes('existing job')) {
        toastType = 'info';
        toastTitle = 'Already Processing';
        errorMessage = 'Your bill is already being sent. Please wait for completion.';
      } else if (errorMessage.includes('No printable orders found')) {
        toastType = 'info';
        toastTitle = 'No Orders Available';
        errorMessage = 'No orders with successful payment found for today. Only orders with successful payment from today can be sent to the kiosk.';
      }

      Toast.show({
        type: toastType,
        text1: toastTitle,
        text2: errorMessage.length > 100 ? 
          `${errorMessage.substring(0, 100)}...` : 
          errorMessage,
        position: 'top',
        visibilityTime: 8000, // Longer visibility for error messages
      });

      // Also log the full error for debugging
      console.error('💥 Full error details:', {
        message: errorMessage,
        originalError: error,
        stack: error.stack
      });
    }

    // Reset scan state after a delay
    setTimeout(() => {
      setScanned(false);
    }, 3000);
  };

  const resetScanner = () => {
    setScanned(false);
  };

  const renderPermissionRequest = () => (
    <View style={styles.permissionContainer}>
      <IconButton
        icon="camera"
        size={80}
        iconColor={colors.gray}
      />
      <Title style={styles.permissionTitle}>Camera Permission Required</Title>
      <Text style={styles.permissionText}>
        We need access to your camera to scan QR codes at the canteen pickup counter.
      </Text>
      <Button
        mode="contained"
        onPress={getCameraPermissions}
        style={styles.permissionButton}
      >
        Grant Permission
      </Button>
    </View>
  );

  const renderCameraView = () => (
    <View style={styles.cameraContainer}>
      <CameraView
        style={styles.camera}
        facing="back"
        onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
        barcodeScannerSettings={{
          barcodeTypes: ['qr'],
        }}
      />
      
      {/* Overlay */}
      <View style={styles.overlay}>
        <View style={styles.overlayTop} />
        <View style={styles.overlayMiddle}>
          <View style={styles.overlaySide} />
          <View style={styles.scanArea}>
            <View style={[styles.corner, styles.topLeft]} />
            <View style={[styles.corner, styles.topRight]} />
            <View style={[styles.corner, styles.bottomLeft]} />
            <View style={[styles.corner, styles.bottomRight]} />
          </View>
          <View style={styles.overlaySide} />
        </View>
        <View style={styles.overlayBottom}>
          <Text style={styles.instructionText}>
            Position the QR code within the frame to scan
          </Text>
          {loading && (
            <View style={styles.loadingContainer}>
              <EnhancedQRLoader 
                size="small" 
                text="Processing QR code..."
                subText="Analyzing the scanned code"
              />
            </View>
          )}
          {scanned && !loading && (
            <Button
              mode="contained"
              onPress={resetScanner}
              style={styles.resetButton}
              buttonColor={colors.white}
              textColor={colors.primary}
            >
              Scan Again
            </Button>
          )}
        </View>
      </View>
    </View>
  );

  const renderInstructions = () => (
    <Card style={styles.instructionsCard}>
      <Card.Content>
        <Title style={styles.instructionsTitle}>QR Scanner</Title>
        
        <View style={styles.instructionCategory}>
          <Text style={styles.categoryTitle}>🖨️ Billing Kiosk</Text>
          <View style={styles.instructionStep}>
            <Text style={styles.stepNumber}>1.</Text>
            <Text style={styles.stepText}>Find the billing kiosk with QR display</Text>
          </View>
          <View style={styles.instructionStep}>
            <Text style={styles.stepNumber}>2.</Text>
            <Text style={styles.stepText}>Scan the kiosk QR to print today's bills</Text>
          </View>
          <View style={styles.instructionStep}>
            <Text style={styles.stepNumber}>3.</Text>
            <Text style={styles.stepText}>Your pending orders will be printed automatically</Text>
          </View>
        </View>
      </Card.Content>
    </Card>
  );

  if (hasPermission === null) {
    return (
      <View style={styles.loadingContainer}>
        <EnhancedQRLoader 
          size="large" 
          text="Requesting camera permission..."
          subText="Please allow camera access to scan QR codes"
        />
      </View>
    );
  }

  if (hasPermission === false) {
    return (
      <SafeAreaView style={styles.container}>
        {renderPermissionRequest()}
        <BottomNavigation navigation={navigation} currentRoute="QRScanner" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {renderCameraView()}
      {renderInstructions()}
      <BottomNavigation navigation={navigation} currentRoute="QRScanner" />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loadingText: {
    marginTop: spacing.md,
    fontSize: fontSize.md,
    color: colors.textSecondary,
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  permissionTitle: {
    fontSize: fontSize.xl,
    textAlign: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  permissionText: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: spacing.xl,
  },
  permissionButton: {
    paddingHorizontal: spacing.xl,
  },
  cameraContainer: {
    flex: 1,
    position: 'relative',
  },
  camera: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  overlayTop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  overlayMiddle: {
    flexDirection: 'row',
    height: 250,
  },
  overlaySide: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  scanArea: {
    width: 250,
    height: 250,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: colors.primary,
  },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 3,
    borderLeftWidth: 3,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 3,
    borderRightWidth: 3,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3,
    borderRightWidth: 3,
  },
  overlayBottom: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  instructionText: {
    color: colors.white,
    fontSize: fontSize.md,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
  },
  loadingText: {
    color: colors.white,
    marginLeft: spacing.sm,
  },
  resetButton: {
    marginTop: spacing.md,
  },
  instructionsCard: {
    margin: spacing.md,
  },
  instructionsTitle: {
    fontSize: fontSize.lg,
    marginBottom: spacing.md,
  },
  instructionCategory: {
    marginBottom: spacing.lg,
  },
  categoryTitle: {
    fontSize: fontSize.md,
    fontWeight: 'bold',
    color: colors.primary,
    marginBottom: spacing.sm,
  },
  instructionStep: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  stepNumber: {
    fontSize: fontSize.md,
    fontWeight: 'bold',
    color: colors.primary,
    marginRight: spacing.sm,
    minWidth: 20,
  },
  stepText: {
    fontSize: fontSize.md,
    color: colors.text,
    flex: 1,
    lineHeight: 20,
  },
});

export default QRScannerScreen;
