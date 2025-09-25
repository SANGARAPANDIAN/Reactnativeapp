import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import {
  Card,
  Text,
  Chip,
  Badge,
  IconButton,
  Button,
} from 'react-native-paper';
import { MaterialIcons } from '@expo/vector-icons';

import { formatCurrency, formatDate, formatTime, formatOrderDateTime } from '../utils/helpers';
import { colors, spacing, fontSize, borderRadius } from '../constants/theme';

const OrderCard = ({ order, onPress, handleRetryOrder }) => {
  // Debug: Log the order data to see what we're getting
  console.log('📦 OrderCard received order data:', order);
  
  const {
    order_id,
    order_status,
    order_items,
    created_at,
    estimated_time,
    COD,
  } = order;

  console.log('📋 Extracted order fields:', {
    order_id,
    order_status,
    order_items_count: order_items?.length,
    created_at,
    first_item_structure: order_items?.[0] ? {
      hasPrice: 'price' in order_items[0],
      hasQuantity: 'quantity' in order_items[0],
      hasDish: 'dish' in order_items[0],
      dishKeys: order_items[0].dish ? Object.keys(order_items[0].dish) : 'no dish',
      itemKeys: Object.keys(order_items[0])
    } : 'no items'
  });

  // Calculate total amount from order items
  const totalAmount = (order_items || []).reduce((total, item) => {
    return total + (item.price * item.quantity);
  }, 0);

  console.log('💰 Calculated total amount:', totalAmount);

  // Helper function to get dish name
  const getItemName = (item) => {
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
    // First try to get category from order_items table via dish_category_id relationship
    if (item.category?.dish_category_name) return item.category.dish_category_name;
    // Then try dish.category relationship (for backward compatibility)
    if (item.dish?.category?.dish_category_name) return item.dish.category.dish_category_name;
    // Fallbacks for other possible structures
    if (item.dish?.dish_category?.dish_category_name) return item.dish.dish_category.dish_category_name;
    if (item.dish?.main_category?.dish_category_name) return item.dish.main_category.dish_category_name;
    if (item.dish?.categories?.dish_category_name) return item.dish.categories.dish_category_name;
    return 'Unknown Category';
  };

  const getStatusColor = (status) => {
    // Check for COD orders first
    if (order.COD || order.payment_method === 'COD' || order.payment_status === 'cod') {
      return '#87CEEB'; // Light blue for COD
    }
    
    // Check payment status if available
    if (order.payment_status) {
      switch (order.payment_status?.toLowerCase()) {
        case 'success':
        case 'completed':
          return '#22c55e'; // Green for success
        case 'failed':
        case 'failure':
          return '#ef4444'; // Red for failed
        case 'cod':
        case 'cash_on_delivery':
          return '#87CEEB'; // Light blue for COD
        default:
          break;
      }
    }
    
    // Fallback to order status
    switch (status?.toLowerCase()) {
      case 'pending':
        return colors.warning;
      case 'confirmed':
      case 'paid':
        return '#22c55e'; // Green for success
      case 'success':
        return '#22c55e'; // Green for success
      case 'completed':
      case 'delivered':
        return '#22c55e'; // Green for success
      case 'cancelled':
      case 'failed':
        return '#ef4444'; // Red for failed
      default:
        return colors.gray;
    }
  };

  const getStatusText = (status) => {
    switch (status?.toLowerCase()) {
      case 'pending':
        // Check if this is a COD order based on order data
        if (order.COD || order.payment_method === 'COD') {
          return 'COD';
        }
        // Check payment status if available
        if (order.payment_status) {
          return getPaymentStatusDisplay(order.payment_status);
        }
        return 'Pending';
      case 'confirmed':
        return 'Confirmed';
      case 'completed':
        return 'Completed';
      case 'delivered':
        return 'Delivered';
      case 'cancelled':
        return 'Cancelled';
      case 'paid':
        return 'Paid';
      case 'success':
        return 'Success';
      case 'failed':
        return 'Failed';
      default:
        return status || 'Unknown';
    }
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
        return 'Payment Failed';
      case 'failed_stock_released':
        return 'Failed (Stock Restored)';
      case 'failure':
        return 'Payment Failed';
      default:
        return paymentStatus || 'Pending';
    }
  };

  // Check if this is a failed order
  const isFailedOrder = order.payment_status === 'failed' || 
                       order.payment_status === 'failed_stock_released';

  const itemCount = (order_items || []).reduce((total, item) => total + item.quantity, 0);
  const firstThreeItems = (order_items || []).slice(0, 3);
  const remainingItemsCount = (order_items || []).length - 3;

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
      <Card style={[styles.card, isFailedOrder && styles.failedOrderCard]}>
        <View style={styles.cardContent}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.orderInfo}>
              <Text style={styles.tokenNumber}>#ORD{order_id}</Text>
            </View>
            <View style={styles.statusContainer}>
              <Chip
                mode="contained"
                style={[styles.statusChip, { backgroundColor: getStatusColor(order_status) + '20' }]}
                textStyle={[styles.statusText, { color: getStatusColor(order_status) }]}
                compact
              >
                {getStatusText(order_status)}
              </Chip>
            </View>
          </View>

          {/* Items */}
          <View style={styles.itemsContainer}>
            <Text style={styles.itemsLabel}>Items ({itemCount}):</Text>
            <View style={styles.itemsList}>
              {firstThreeItems.map((item, index) => (
                <Text key={index} style={styles.itemText} numberOfLines={1}>
                  {item.quantity}x {getItemName(item)}
                </Text>
              ))}
              {remainingItemsCount > 0 && (
                <Text style={styles.moreItemsText}>
                  +{remainingItemsCount} more items
                </Text>
              )}
            </View>
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <View style={styles.timeContainer}>
              <Text style={styles.timeLabel}>
                Ordered:
              </Text>
              <View style={styles.timeDetails}>
                <Text style={styles.timeText}>
                  {formatOrderDateTime(created_at)}
                </Text>
                {order_status?.toLowerCase() === 'pending' && estimated_time && (
                  <Text style={styles.estimatedTime}>
                    Est: {estimated_time}m
                  </Text>
                )}
              </View>
            </View>
            <Text style={styles.totalAmount}>
              {formatCurrency(totalAmount)}
            </Text>
          </View>

          {/* Failed Order Message and Retry Button */}
          {isFailedOrder && (
            <View style={styles.failedOrderSection}>
              <View style={styles.failedMessage}>
                <MaterialIcons name="error-outline" size={16} color={colors.error} />
                <Text style={styles.failedText}>
                  {order.payment_status === 'failed_stock_released' 
                    ? 'Payment failed - Item quantities have been restored' 
                    : 'Payment failed - Please try again'}
                </Text>
              </View>
              <Button
                mode="outlined"
                onPress={(e) => {
                  e.stopPropagation();
                  handleRetryOrder && handleRetryOrder(order);
                }}
                style={styles.retryButton}
                icon="refresh"
                compact
              >
                Retry Order
              </Button>
            </View>
          )}
        </View>
      </Card>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    marginVertical: spacing.xs,
    elevation: 2,
  },
  cardContent: {
    padding: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  orderInfo: {
    flex: 1,
  },
  tokenNumber: {
    fontSize: fontSize.lg,
    fontWeight: 'bold',
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  statusContainer: {
    alignItems: 'flex-end',
  },
  statusChip: {
    borderRadius: borderRadius.round,
  },
  statusText: {
    fontSize: fontSize.xs,
    fontWeight: 'bold',
  },
  itemsContainer: {
    marginBottom: spacing.md,
  },
  itemsLabel: {
    fontSize: fontSize.sm,
    fontWeight: '500',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  itemsList: {
    paddingLeft: spacing.sm,
  },
  itemText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  moreItemsText: {
    fontSize: fontSize.sm,
    color: colors.primary,
    fontWeight: '500',
    marginTop: spacing.xs,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  timeContainer: {
    flex: 1,
  },
  timeLabel: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
  },
  timeDetails: {
    marginTop: 2,
  },
  timeText: {
    fontSize: fontSize.sm,
    fontWeight: '500',
    color: colors.text,
  },
  estimatedTime: {
    fontSize: fontSize.xs,
    color: colors.warning,
    fontWeight: '500',
    marginTop: 2,
  },
  totalAmount: {
    fontSize: fontSize.lg,
    fontWeight: 'bold',
    color: colors.primary,
  },
  
  // Failed Order Styles
  failedOrderCard: {
    borderLeftWidth: 4,
    borderLeftColor: colors.error,
    backgroundColor: `${colors.error}10`, // Very light red background
  },
  failedOrderSection: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  failedMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    padding: spacing.xs,
    backgroundColor: `${colors.error}15`,
    borderRadius: 4,
  },
  failedText: {
    marginLeft: spacing.xs,
    fontSize: fontSize.sm,
    color: colors.error,
    fontWeight: '500',
    flex: 1,
  },
  retryButton: {
    borderColor: colors.primary,
    alignSelf: 'flex-end',
  },
});

export default OrderCard;
