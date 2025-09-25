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

import { qrAPI } from '../services';
import BottomNavigation from '../components/BottomNavigation';
import FoodActivityIndicator from '../components/FoodActivityIndicator';
import { EnhancedQRLoader } from '../components/EnhancedLoaders';
import { useToast } from '../contexts/ToastContext';
import { colors, spacing, fontSize } from '../constants/theme';

const QRScannerScreen = ({ navigation }) => {
  const [hasPermission, setHasPermission] = useState(null);
  const [scanned, setScanned] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);

  const { token } = useSelector(state => state.auth);
  const { showSuccess, showError, showInfo } = useToast();

  useEffect(() => {
    getCameraPermissions();
  }, []);

  const getCameraPermissions = async () => {
    const { status } = await Camera.requestCameraPermissionsAsync();
    setHasPermission(status === 'granted');
  };

  const handleBarCodeScanned = async ({ type, data }) => {
    if (scanned || loading) return;

    setScanned(true);
    setLoading(true);

    try {
      console.log('QR Data:', data);
      
      // Call API to process QR scan
      const response = await qrAPI.scanQR(data, token);
      
      if (response.success) {
        // Check if this is a billing kiosk scan
        if (response.ordersCount !== undefined) {
          // This is a billing kiosk response
          if (response.ordersCount > 0) {
            showSuccess(
              `🖨️ Bills Sent for Printing!\nSuccessfully processed ${response.ordersCount} order(s). Your bills are being printed at the kiosk.`,
              4000
            );
            setTimeout(() => {
              navigation.goBack();
            }, 2000);
          } else {
            showInfo(
              'No Pending Orders\nYou have no pending orders for today. All orders have been processed.',
              3000
            );
            setTimeout(() => setScanned(false), 2000);
          }
        } else {
          // Unsupported QR type for this kiosk scanner
          showError(
            'Invalid QR Code\nThis QR code is not supported by the billing kiosk scanner.',
            3000
          );
          setTimeout(() => setScanned(false), 2000);
        }
      } else {
        showInfo(
          response.message || 'No orders to process',
          3000
        );
        setTimeout(() => setScanned(false), 2000);
      }
    } catch (error) {
      console.error('QR Scan Error:', error);
      showError(
        `Scan Failed\n${error.message || 'Failed to process QR code'}`,
        3000
      );
      setTimeout(() => setScanned(false), 2000);
    } finally {
      setLoading(false);
    }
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
