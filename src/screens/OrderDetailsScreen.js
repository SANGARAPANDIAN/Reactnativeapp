import React, { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import {
  Text,
  Card,
  Title,
  Button,
  Chip,
  Divider,
  ActivityIndicator,
} from 'react-native-paper';
import { useSelector } from 'react-redux';
import { SafeAreaView } from 'react-native-safe-area-context';

import { orderAPI } from '../services/api';
import { formatCurrency, formatDate, formatTime } from '../utils/helpers';
import { colors, spacing, fontSize, borderRadius } from '../constants/theme';

const OrderDetailsScreen = ({ navigation, route }) => {
  const { orderId } = route.params;
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const { token } = useSelector(state => state.auth);

  useEffect(() => {
    fetchOrderDetails();
  }, []);

  const fetchOrderDetails = async () => {
    try {
      setLoading(true);
      const response = await orderAPI.getOrderById(orderId, token);
      
      if (response.success) {
        setOrder(response.order);
      } else {
        setError(response.message || 'Failed to fetch order details');
      }
    } catch (error) {
      setError(error.message || 'Failed to fetch order details');
    } finally {
      setLoading(false);
    }
  };

  // Helper function to get item name with fallback
  const getItemName = (item) => {
    console.log('🔍 OrderDetails - Getting item name for item:', JSON.stringify(item, null, 2));
    // First priority: stored dish name in order_items (for data integrity)
    if (item.dish_name) return item.dish_name;
    // Second: relationship with dish table
    if (item.dish?.dish_name) return item.dish.dish_name;
    // Fallbacks for other possible field names
    if (item.name) return item.name;
    if (item.dish?.name) return item.dish.name;
    return `Unknown Item (ID: ${item.dish_id || 'N/A'})`;
  };

  // Helper function to get category name
  const getCategoryName = (item) => {
    console.log('🔍 OrderDetails - Getting category name for item:', JSON.stringify(item, null, 2));
    // First try to get category from order_items table via dish_category_id relationship
    if (item.dish_category?.dish_category_name) return item.dish_category.dish_category_name;
    // Then try direct category relationship (legacy)
    if (item.category?.dish_category_name) return item.category.dish_category_name;
    // Then try dish.category relationship (for backward compatibility)
    if (item.dish?.category?.dish_category_name) return item.dish.category.dish_category_name;
    // Fallbacks for other possible structures
    if (item.dish?.dish_category?.dish_category_name) return item.dish.dish_category.dish_category_name;
    if (item.dish?.main_category?.dish_category_name) return item.dish.main_category.dish_category_name;
    if (item.dish?.categories?.dish_category_name) return item.dish.categories.dish_category_name;
    return 'Unknown Category';
  };

  // Helper function to calculate total from order items
  const calculateOrderTotal = (orderItems) => {
    if (!orderItems || !Array.isArray(orderItems)) return 0;
    
    return orderItems.reduce((total, item) => {
      const price = item.price || 0;
      const quantity = item.quantity || 0;
      return total + (price * quantity);
    }, 0);
  };

  // Get total amount (calculated from items if database total_amount is 0)
  const getTotalAmount = () => {
    const dbTotal = order?.total_amount || 0;
    const calculatedTotal = calculateOrderTotal(order?.order_items);
    
    console.log('💰 Total calculation:', {
      dbTotal,
      calculatedTotal,
      orderItemsCount: order?.order_items?.length || 0
    });
    
    // Use database total if available, otherwise calculate
    return dbTotal > 0 ? dbTotal : calculatedTotal;
  };

  // Helper function to get payment status display
  const getPaymentStatusDisplay = (paymentStatus) => {
    switch (paymentStatus?.toLowerCase()) {
      case 'success':
        return 'Success';
      case 'completed':
        return 'Success';
      case 'cod':
        return 'COD';
      case 'cash_on_delivery':
        return 'COD';
      case 'failed':
        return 'Failed';
      case 'failure':
        return 'Failed';
      default:
        return paymentStatus || 'Pending';
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'pending':
        return colors.warning;
      case 'completed':
        return colors.success;
      case 'cancelled':
        return colors.error;
      default:
        return colors.gray;
    }
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'pending':
        return 'Being Prepared';
      case 'completed':
        return 'Delivered';
      case 'cancelled':
        return 'Cancelled';
      default:
        return status;
    }
  };

  const handleTrackOrder = () => {
    if (order?.order_status === 'pending') {
      Alert.alert(
        'Track Order',
        'Use the QR Scanner to track your order at the canteen pickup counter.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Open QR Scanner',
            onPress: () => navigation.navigate('QR Scanner'),
          },
        ]
      );
    }
  };

  const renderOrderHeader = () => (
    <Card style={styles.headerCard}>
      <Card.Content>
        <View style={styles.headerContent}>
          <View style={styles.orderInfo}>
            <Text style={styles.tokenNumber}>#{order.token_number || order.order_id}</Text>
            <Text style={styles.orderId}>#ORD{order.order_id}</Text>
            <Text style={styles.orderDate}>
              {formatDate(order.created_at)}
            </Text>
          </View>
          <View style={styles.statusContainer}>
            <Chip
              mode="contained"
              style={[styles.statusChip, { backgroundColor: getStatusColor(order.order_status) + '20' }]}
              textStyle={[styles.statusText, { color: getStatusColor(order.order_status) }]}
            >
              {getStatusText(order.order_status)}
            </Chip>
          </View>
        </View>
      </Card.Content>
    </Card>
  );

  const renderOrderItems = () => (
    <Card style={styles.itemsCard}>
      <Card.Content>
        <Title style={styles.cardTitle}>Order Items</Title>
        {order.order_items?.map((item, index) => (
          <View key={index} style={styles.itemRow}>
            <View style={styles.itemDetails}>
              <Text style={styles.itemName}>{getItemName(item)}</Text>
              {/* <Text style={styles.itemCategory}>
                {getCategoryName(item)}
              </Text> */}
              <Text style={styles.itemPrice}>
                {formatCurrency(item.price || 0)} each
              </Text>
            </View>
            <View style={styles.itemQuantity}>
              <Text style={styles.quantityText}>×{item.quantity || 0}</Text>
              <Text style={styles.itemTotal}>
                {formatCurrency((item.price || 0) * (item.quantity || 0))}
              </Text>
            </View>
          </View>
        ))}
        
        <Divider style={styles.divider} />
        
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total Amount</Text>
          <Text style={styles.totalAmount}>
            {formatCurrency(getTotalAmount())}
          </Text>
        </View>
      </Card.Content>
    </Card>
  );

  const renderPaymentDetails = () => {
    const isCODOrder = order.COD || order.payment_method === 'COD' || order.payment_status === 'cod';
    
    // Define colors based on requirements
    let paymentStatusColor;
    if (isCODOrder) {
      paymentStatusColor = '#87CEEB'; // Light blue for COD
    } else if (order.payment_status === 'success' || order.payment_status === 'completed') {
      paymentStatusColor = '#22c55e'; // Green for success
    } else if (order.payment_status === 'failed' || order.payment_status === 'failure') {
      paymentStatusColor = '#ef4444'; // Red for failed
    } else {
      paymentStatusColor = colors.warning; // Default warning color
    }

    return (
      <Card style={styles.paymentCard}>
        <Card.Content>
          <Title style={styles.cardTitle}>Payment Details</Title>
          
          <View style={styles.paymentRow}>
            <Text style={styles.paymentLabel}>Transaction ID</Text>
            <Text style={styles.paymentValue}>
              {isCODOrder ? 'N/A' : (order.rz_transaction_id || order.transaction_id || order.razorpay_payment_id || 'N/A')}
            </Text>
          </View>
          
          <View style={styles.paymentRow}>
            <Text style={styles.paymentLabel}>Payment Method</Text>
            <Text style={styles.paymentValue}>
              {isCODOrder ? 'Cash on Delivery' : (order.payment_method || 'UPI')}
            </Text>
          </View>
          
          <View style={styles.paymentRow}>
            <Text style={styles.paymentLabel}>Payment Status</Text>
            <Chip
              mode="outlined"
              style={[styles.paymentStatusChip, { borderColor: paymentStatusColor }]}
              textStyle={{ color: paymentStatusColor }}
              compact
            >
              {isCODOrder ? 'Pending' : getPaymentStatusDisplay(order.payment_status || order.razorpay_payment_status)}
            </Chip>
          </View>
          
          <View style={styles.paymentRow}>
            <Text style={styles.paymentLabel}>Amount {isCODOrder ? 'to Pay' : 'Paid'}</Text>
            <Text style={[styles.paymentValue, isCODOrder ? styles.pendingAmount : styles.paidAmount]}>
              {isCODOrder ? formatCurrency(getTotalAmount()) : formatCurrency(order.amount_paid || getTotalAmount())}
            </Text>
          </View>
        </Card.Content>
      </Card>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading order details...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
          <Button mode="contained" onPress={fetchOrderDetails}>
            Retry
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  if (!order) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>Order not found</Text>
          <Button mode="contained" onPress={() => navigation.goBack()}>
            Go Back
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        {renderOrderHeader()}
        {renderOrderItems()}
        {renderPaymentDetails()}
      </ScrollView>

      <View style={styles.footer}>
        {order.order_status === 'pending' && (
          <Button
            mode="contained"
            onPress={handleTrackOrder}
            style={styles.trackButton}
            icon="qrcode-scan"
          >
            Track at Canteen
          </Button>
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
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  errorText: {
    fontSize: fontSize.md,
    color: colors.error,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  scrollContainer: {
    padding: spacing.md,
  },
  headerCard: {
    marginBottom: spacing.md,
    elevation: 2,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  orderInfo: {
    flex: 1,
  },
  tokenNumber: {
    fontSize: fontSize.xl,
    fontWeight: 'bold',
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  orderId: {
    fontSize: fontSize.md,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  orderDate: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  statusContainer: {
    alignItems: 'flex-end',
  },
  statusChip: {
    borderRadius: borderRadius.round,
  },
  statusText: {
    fontSize: fontSize.sm,
    fontWeight: 'bold',
  },
  itemsCard: {
    marginBottom: spacing.md,
    elevation: 2,
  },
  paymentCard: {
    marginBottom: spacing.md,
    elevation: 2,
  },
  cardTitle: {
    fontSize: fontSize.lg,
    fontWeight: 'bold',
    marginBottom: spacing.md,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemDetails: {
    flex: 1,
  },
  itemName: {
    fontSize: fontSize.md,
    fontWeight: '500',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  itemCategory: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  itemPrice: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
  },
  itemQuantity: {
    alignItems: 'flex-end',
  },
  quantityText: {
    fontSize: fontSize.md,
    fontWeight: 'bold',
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  itemTotal: {
    fontSize: fontSize.md,
    fontWeight: 'bold',
    color: colors.text,
  },
  divider: {
    marginVertical: spacing.md,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontSize: fontSize.lg,
    fontWeight: 'bold',
    color: colors.text,
  },
  totalAmount: {
    fontSize: fontSize.xl,
    fontWeight: 'bold',
    color: colors.primary,
  },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  paymentLabel: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
  },
  paymentValue: {
    fontSize: fontSize.md,
    fontWeight: '500',
    color: colors.text,
  },
  paymentStatusChip: {
    borderRadius: borderRadius.round,
  },
  paidAmount: {
    color: colors.success,
    fontWeight: 'bold',
  },
  pendingAmount: {
    color: colors.warning,
    fontWeight: 'bold',
  },
  footer: {
    padding: spacing.md,
    backgroundColor: colors.background,
    elevation: 4,
  },
  trackButton: {
    paddingVertical: spacing.xs,
  },
});

export default OrderDetailsScreen;
