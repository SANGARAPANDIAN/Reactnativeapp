import React, { useState, useEffect } from 'react';
import { View, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { Text, Card, Chip, Button, Title, Divider } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { orderAPI } from '../services/supabaseAPI';
import { useToast } from '../contexts/ToastContext';
import { colors, spacing, fontSize } from '../constants/theme';
import { formatCurrency, formatDateTime } from '../utils/helpers';

const FailedOrdersScreen = ({ navigation }) => {
  const [failedOrders, setFailedOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  
  const { user } = useSelector(state => state.auth);
  const { showSuccess, showError } = useToast();

  useEffect(() => {
    loadFailedOrders();
  }, []);

  const loadFailedOrders = async () => {
    try {
      setLoading(true);
      
      // For admin users, show all failed orders; for regular users, show their failed orders
      const isAdmin = user?.user_type === 4 || user?.role === 'admin'; // Adjust according to your admin logic
      
      let response;
      if (isAdmin) {
        response = await orderAPI.getFailedOrders(100);
      } else {
        response = await orderAPI.getUserFailedOrders(user?.user_id || user?.id);
      }
      
      if (response.success) {
        setFailedOrders(response.data || []);
      } else {
        showError('Failed to load failed orders');
      }
    } catch (error) {
      console.error('Error loading failed orders:', error);
      showError('Error loading failed orders: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadFailedOrders();
    setRefreshing(false);
  };

  const retryOrder = (orderId) => {
    // Navigate back to cart/menu to retry the order
    showSuccess('Please add items to cart and try ordering again');
    navigation.navigate('Menu');
  };

  const getStatusColor = (paymentStatus) => {
    switch (paymentStatus) {
      case 'failed':
        return colors.error;
      case 'failed_stock_released':
        return colors.warning;
      default:
        return colors.textSecondary;
    }
  };

  const getStatusText = (paymentStatus) => {
    switch (paymentStatus) {
      case 'failed':
        return 'Payment Failed';
      case 'failed_stock_released':
        return 'Failed (Stock Restored)';
      default:
        return 'Failed';
    }
  };

  const renderFailedOrder = (order) => {
    const totalAmount = order.order_items?.reduce((total, item) => 
      total + (item.quantity * item.price), 0) || 0;
    
    const itemCount = order.order_items?.reduce((total, item) => total + item.quantity, 0) || 0;

    return (
      <Card key={order.order_id} style={styles.orderCard}>
        <Card.Content>
          <View style={styles.orderHeader}>
            <Text style={styles.orderId}>Order #{order.order_id}</Text>
            <Chip
              mode="outlined"
              style={[styles.statusChip, { borderColor: getStatusColor(order.payment_status) }]}
              textStyle={{ color: getStatusColor(order.payment_status) }}
              compact
            >
              {getStatusText(order.payment_status)}
            </Chip>
          </View>

          <Text style={styles.orderDate}>
            {formatDateTime(order.created_at)}
          </Text>

          <Divider style={styles.divider} />

          <View style={styles.orderDetails}>
            <Text style={styles.detailText}>
              Items: {itemCount} • Total: {formatCurrency(totalAmount)}
            </Text>
            {order.user && (
              <Text style={styles.detailText}>
                Customer: {order.user.username} ({order.user.email})
              </Text>
            )}
          </View>

          {order.order_items && order.order_items.length > 0 && (
            <View style={styles.itemsList}>
              <Text style={styles.itemsTitle}>Items:</Text>
              {order.order_items.slice(0, 3).map((item, index) => (
                <Text key={index} style={styles.itemText}>
                  • {item.dish?.name || 'Unknown Item'} × {item.quantity} - {formatCurrency(item.price * item.quantity)}
                </Text>
              ))}
              {order.order_items.length > 3 && (
                <Text style={styles.moreItems}>
                  +{order.order_items.length - 3} more items
                </Text>
              )}
            </View>
          )}

          <View style={styles.actionButtons}>
            <Button
              mode="outlined"
              onPress={() => retryOrder(order.order_id)}
              style={styles.retryButton}
              compact
            >
              Retry Order
            </Button>
          </View>
        </Card.Content>
      </Card>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text>Loading failed orders...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <Title style={styles.title}>Failed Orders</Title>
        
        {failedOrders.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Card.Content>
              <Text style={styles.emptyText}>No failed orders found</Text>
              <Text style={styles.emptySubText}>
                All your payments have been processed successfully!
              </Text>
            </Card.Content>
          </Card>
        ) : (
          <>
            <Text style={styles.countText}>
              Found {failedOrders.length} failed order{failedOrders.length !== 1 ? 's' : ''}
            </Text>
            {failedOrders.map(renderFailedOrder)}
          </>
        )}
      </ScrollView>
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
  },
  scrollContainer: {
    padding: spacing.md,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: 'bold',
    marginBottom: spacing.md,
    color: colors.textPrimary,
  },
  countText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  orderCard: {
    marginBottom: spacing.md,
    elevation: 2,
    borderLeftWidth: 4,
    borderLeftColor: colors.error,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  orderId: {
    fontSize: fontSize.lg,
    fontWeight: 'bold',
    color: colors.textPrimary,
  },
  statusChip: {
    backgroundColor: 'transparent',
  },
  orderDate: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  divider: {
    marginVertical: spacing.sm,
  },
  orderDetails: {
    marginBottom: spacing.sm,
  },
  detailText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  itemsList: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  itemsTitle: {
    fontSize: fontSize.sm,
    fontWeight: 'bold',
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  itemText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: spacing.xxs,
  },
  moreItems: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    fontStyle: 'italic',
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: spacing.md,
  },
  retryButton: {
    borderColor: colors.primary,
  },
  emptyCard: {
    marginTop: spacing.xl,
  },
  emptyText: {
    fontSize: fontSize.lg,
    fontWeight: 'bold',
    textAlign: 'center',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  emptySubText: {
    fontSize: fontSize.md,
    textAlign: 'center',
    color: colors.textSecondary,
  },
});

export default FailedOrdersScreen;