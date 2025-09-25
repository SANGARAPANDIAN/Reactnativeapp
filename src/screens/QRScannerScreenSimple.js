import React, { useState } from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import {
  Text,
  Button,
  Card,
  Title,
  TextInput,
  ActivityIndicator,
  IconButton,
} from 'react-native-paper';
import { useSelector } from 'react-redux';
import { SafeAreaView } from 'react-native-safe-area-context';

import { qrAPI } from '../services';
import { EnhancedQRLoader } from '../components/EnhancedLoaders';
import { colors, spacing, fontSize } from '../constants/theme';

const QRScannerScreenSimple = ({ navigation }) => {
  const [qrInput, setQrInput] = useState('');
  const [loading, setLoading] = useState(false);

  const { token } = useSelector(state => state.auth);

  const handleManualQRInput = async () => {
    if (!qrInput.trim()) {
      Alert.alert('Error', 'Please enter a QR code value');
      return;
    }

    setLoading(true);

    try {
      console.log('Processing QR:', qrInput);
      
      // Call our enhanced QR API
      const response = await qrAPI.scanQR(qrInput, token);
      
      if (response.success) {
        // Check if this is a billing kiosk scan
        if (response.ordersCount !== undefined) {
          // This is a billing kiosk response
          if (response.ordersCount > 0) {
            Alert.alert(
              'Bills Sent for Printing! 🖨️',
              `Successfully processed ${response.ordersCount} order(s) for printing.\n\nYour bills are being printed at the kiosk.`,
              [
                {
                  text: 'OK',
                  onPress: () => {
                    setQrInput('');
                    setLoading(false);
                  }
                }
              ]
            );
          } else {
            Alert.alert(
              'No Pending Orders',
              'You have no pending orders for today. All your orders have already been processed.',
              [
                {
                  text: 'OK',
                  onPress: () => {
                    setQrInput('');
                    setLoading(false);
                  }
                }
              ]
            );
          }
        } else {
          // This is a table order or other type
          setLoading(false);
          navigation.navigate('TokenDisplay', {
            order: response.order,
            tokenNumber: response.order.tokenNumber,
          });
        }
      } else {
        Alert.alert(
          'Scan Result',
          response.message || 'No orders to process',
          [
            {
              text: 'Try Again',
              onPress: () => {
                setQrInput('');
                setLoading(false);
              }
            }
          ]
        );
      }
    } catch (error) {
      console.error('QR Processing Error:', error);
      setLoading(false);
      Alert.alert(
        'Processing Failed',
        error.message || 'Failed to process QR code',
        [
          {
            text: 'Try Again',
            onPress: () => setQrInput('')
          }
        ]
      );
    }
  };

  const handleTestQRScan = () => {
    // Simulate scanning a table order QR code
    setQrInput('{"type":"table_order","tableNumber":5,"restaurantId":1,"timestamp":"2025-09-04T10:30:00.000Z"}');
  };

  const handleTestBillingKiosk = () => {
    // Simulate scanning the billing kiosk QR code
    setQrInput('{"type":"billing_kiosk","kiosk_id":"KIOSK_1725456789","timestamp":"2025-09-04T10:30:00.000Z","action":"print_today_bills"}');
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        <Card style={styles.instructionsCard}>
          <Card.Content>
            <Title style={styles.title}>QR Code Scanner</Title>
            <Text style={styles.subtitle}>
              Test QR scanning functionality for both pickup counter and billing kiosk.
            </Text>
          </Card.Content>
        </Card>

        <Card style={styles.inputCard}>
          <Card.Content>
            <Text style={styles.inputLabel}>Manual QR Input (for testing)</Text>
            <TextInput
              label="Enter QR Code Data"
              value={qrInput}
              onChangeText={setQrInput}
              mode="outlined"
              style={styles.input}
              placeholder="Enter QR code value or use test button"
            />
            
            <Button
              mode="contained"
              onPress={handleManualQRInput}
              loading={loading}
              disabled={loading || !qrInput.trim()}
              style={styles.button}
            >
              Process QR Code
            </Button>

            <Button
              mode="outlined"
              onPress={handleTestQRScan}
              disabled={loading}
              style={styles.testButton}
              icon="test-tube"
            >
              Test Table Order QR
            </Button>

            <Button
              mode="outlined"
              onPress={handleTestBillingKiosk}
              disabled={loading}
              style={styles.testButton}
              icon="printer"
            >
              Test Billing Kiosk QR
            </Button>
          </Card.Content>
        </Card>

        <Card style={styles.infoCard}>
          <Card.Content>
            <Title style={styles.infoTitle}>QR Scanner Options</Title>
            <View style={styles.stepContainer}>
              <Text style={styles.sectionTitle}>🏪 Pickup Counter</Text>
              <Text style={styles.step}>• Scan table QR to view your order token</Text>
              
              <Text style={styles.sectionTitle}>🖨️ Billing Kiosk</Text>
              <Text style={styles.step}>• Scan kiosk QR to print today's pending bills</Text>
              <Text style={styles.step}>• Orders automatically move to completed status</Text>
            </View>
          </Card.Content>
        </Card>

        {loading && (
          <View style={styles.loadingOverlay}>
            <EnhancedQRLoader 
              size="large" 
              text="Processing QR code..."
              subText="Analyzing and validating input"
            />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    padding: spacing.md,
  },
  instructionsCard: {
    marginBottom: spacing.md,
    elevation: 2,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: spacing.sm,
    color: colors.primary,
  },
  subtitle: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  inputCard: {
    marginBottom: spacing.md,
    elevation: 2,
  },
  inputLabel: {
    fontSize: fontSize.md,
    fontWeight: '500',
    marginBottom: spacing.sm,
    color: colors.text,
  },
  input: {
    marginBottom: spacing.md,
  },
  button: {
    marginBottom: spacing.sm,
    paddingVertical: spacing.xs,
  },
  testButton: {
    paddingVertical: spacing.xs,
  },
  infoCard: {
    elevation: 2,
  },
  infoTitle: {
    fontSize: fontSize.lg,
    fontWeight: 'bold',
    marginBottom: spacing.md,
    color: colors.text,
  },
  stepContainer: {
    paddingLeft: spacing.sm,
  },
  sectionTitle: {
    fontSize: fontSize.md,
    fontWeight: 'bold',
    color: colors.primary,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  step: {
    fontSize: fontSize.md,
    color: colors.text,
    marginBottom: spacing.sm,
    lineHeight: 20,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: colors.white,
    fontSize: fontSize.md,
    marginTop: spacing.md,
  },
});

export default QRScannerScreenSimple;
