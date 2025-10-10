import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  RefreshControl,
} from 'react-native';
import {
  Text,
  Title,
  SegmentedButtons,
} from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';
import { useToast } from '../contexts/ToastContext';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  fetchOrdersStart,
  fetchOrdersSuccess,
  fetchOrdersFailure,
} from '../redux/slices/orderSlice';
import { orderAPI } from '../services/api';
import { orderAPI as supabaseOrderAPI } from '../services/supabaseAPI';
import OrderCard from '../components/OrderCard';
import BottomNavigation from '../components/BottomNavigation';
import { OrdersLoader } from '../components/SpecializedLoaders';
import { EnhancedOrdersLoader } from '../components/EnhancedLoaders';
import { colors, spacing, fontSize, borderRadius } from '../constants/theme';
import { formatDate } from '../utils/helpers';

const OrdersScreen = ({ navigation }) => {
  const [selectedTab, setSelectedTab] = useState('pending');
  const [refreshing, setRefreshing] = useState(false);
  const [failedOrders, setFailedOrders] = useState([]);

  const dispatch = useDispatch();
  const { token, user, loading: authLoading } = useSelector(state => state.auth);
  const { pendingOrders, completedOrders, loading, error } = useSelector(state => state.orders);
  const { showSuccess, showError, showInfo } = useToast();

  const getCurrentOrders = () => {
    switch (selectedTab) {
      case 'pending':
        return pendingOrders;
      case 'completed':
        return completedOrders;
      case 'failed':
        return failedOrders;
      default:
        return pendingOrders;
    }
  };

  const currentOrders = getCurrentOrders();

  useEffect(() => {
    console.log('📊 OrdersScreen useEffect - Auth loading:', authLoading);
    console.log('📊 OrdersScreen useEffect - User:', user);
    console.log('📊 OrdersScreen useEffect - Token:', !!token);
    
    // Only fetch orders if user is available and not loading
    if (!authLoading && (user?.user_id || user?.id)) {
      console.log('✅ Conditions met, fetching orders...');
      fetchOrders();
    } else {
      console.log('⏳ Waiting for authentication to complete...');
    }
  }, [fetchOrders, user?.user_id, user?.id, authLoading]); // Add authLoading to dependencies

  const fetchOrders = useCallback(async () => {
    try {
      dispatch(fetchOrdersStart());
      console.log('🔍 Fetching orders with token:', token);
      console.log('👤 Current user:', user);
      
      const userId = user?.user_id || user?.id;
      console.log('🆔 Using user ID for orders:', userId);
      
      if (!userId) {
        console.log('❌ No user ID found, cannot fetch user-specific orders');
        dispatch(fetchOrdersFailure('User not logged in'));
        return;
      }
      
      const response = await orderAPI.getOrders(token, userId);
      
      console.log('📦 Orders response:', response);

      if (response.success) {
        console.log('✅ Orders fetched successfully:', response.orders);
        console.log('📊 Order details:', response.orders.map(order => ({
          order_id: order.order_id,
          status: order.order_status,
          items_count: order.order_items?.length || 0,
          created_at: order.created_at
        })));
        
        // Sort orders by created_at in descending order (recent first)
        const sortOrdersByDate = (orders) => {
          return orders.sort((a, b) => {
            const dateA = new Date(a.created_at);
            const dateB = new Date(b.created_at);
            return dateB.getTime() - dateA.getTime(); // Recent first
          });
        };
        
        const pendingOrders = sortOrdersByDate(
          response.orders.filter(order => 
            (order.order_status === 'PENDING' || order.order_status === 'CONFIRMED') &&
            order.payment_status !== 'failed' && 
            order.payment_status !== 'failed_stock_released'
          )
        );
        const completedOrders = sortOrdersByDate(
          response.orders.filter(order => 
            (order.order_status === 'COMPLETED' || order.order_status === 'DELIVERED') &&
            order.payment_status !== 'failed' && 
            order.payment_status !== 'failed_stock_released'
          )
        );
        
        dispatch(fetchOrdersSuccess({
          pending: pendingOrders,
          completed: completedOrders,
        }));

        // Fetch failed orders separately using supabaseAPI
        try {
          console.log('🔍 Fetching failed orders for user:', userId);
          const failedResponse = await supabaseOrderAPI.getUserFailedOrders(userId);
          if (failedResponse.success) {
            console.log('✅ Failed orders fetched:', failedResponse.data.length);
            const sortedFailedOrders = sortOrdersByDate(failedResponse.data || []);
            setFailedOrders(sortedFailedOrders);
          } else {
            console.log('⚠️ No failed orders or error:', failedResponse.error);
            setFailedOrders([]);
          }
        } catch (failedError) {
          console.error('❌ Error fetching failed orders:', failedError);
          setFailedOrders([]);
        }
      } else {
        console.log('❌ Failed to fetch orders:', response.message);
        dispatch(fetchOrdersFailure(response.message || 'Failed to fetch orders'));
      }
    } catch (error) {
      console.error('❌ Error fetching orders:', error);
      dispatch(fetchOrdersFailure(error.message || 'Failed to fetch orders'));
    }
  }, [dispatch, token, user?.user_id, user?.id]);  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchOrders();
    setRefreshing(false);
  }, [fetchOrders]);

  const handleOrderPress = (order) => {
    navigation.navigate('OrderDetails', { orderId: order.order_id });
  };

  const handleRetryOrder = (failedOrder) => {
    try {
      console.log('🔄 Retrying failed order:', failedOrder.order_id);
      
      // Show user feedback
      showInfo('Redirecting to menu to retry your order...');
      
      // Navigate to menu screen to allow user to reorder
      // You can pass the failed order items as reference if needed
      navigation.navigate('Menu', { 
        retryOrder: true,
        originalOrderId: failedOrder.order_id,
        failedOrderItems: failedOrder.order_items
      });
    } catch (error) {
      console.error('Error retrying order:', error);
      showError('Unable to retry order. Please try again.');
    }
  };

  // Helper function to group orders by date (using IST)
  const groupOrdersByDate = (orders) => {
    const grouped = [];
    let currentDateKey = null;
    
    // Get current date for reference (using local timezone is fine for reference)
    const currentDate = new Date();
    console.log('📅 GROUPING: Current date for reference:', currentDate.toString());
    console.log('📅 GROUPING: Total orders to process:', orders.length);
    
    orders.forEach((order, index) => {
      // Convert UTC to IST using manual calculation (more reliable than toLocaleString)
      const utcDate = new Date(order.created_at);
      const istDate = new Date(utcDate.getTime() + (5.5 * 60 * 60 * 1000));
      
      // Create unique date key using YYYY-MM-DD format for reliable comparison
      const formatDateKey = (date) => {
        // Use UTC methods to avoid timezone shifts
        const utc = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
        const year = utc.getFullYear();
        const month = String(utc.getMonth() + 1).padStart(2, '0');
        const day = String(utc.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };
      
      const orderDateKey = formatDateKey(istDate);
      const orderDateString = istDate.toDateString(); // For display
      
      // ENHANCED Debug logging for each order
      console.log(`📋 GROUPING Order ${index + 1}/${orders.length}:`, {
        orderId: order.order_id,
        utcInput: order.created_at,
        utcParsed: utcDate.toISOString(),
        istCalculated: istDate.toString(),
        orderDateKey: orderDateKey,
        orderDateString: orderDateString,
        currentDateKey: currentDateKey,
        willCreateNewSeparator: orderDateKey !== currentDateKey,
        // Debug timezone handling
        utcTimezoneOffset: utcDate.getTimezoneOffset(),
        istTimezoneOffset: istDate.getTimezoneOffset()
      });
      
      // Only add date separator if we encounter a new date
      if (orderDateKey !== currentDateKey) {
        console.log(`🎯 CREATING new date separator for: ${orderDateKey} (${orderDateString})`);
        // Add date separator with unique key
        grouped.push({
          type: 'date',
          date: orderDateString, // Display format
          fullDate: istDate, // Store the full IST date object for accurate comparison
          id: `date-separator-${orderDateKey}`, // Unique key using YYYY-MM-DD format
        });
        currentDateKey = orderDateKey;
      }
      
      // Add order item with unique key
      grouped.push({
        type: 'order',
        ...order,
        id: `order-${order.order_id || index}`, // Ensure unique key for each order
      });
    });
    
    return grouped;
  };

  const renderOrderItem = ({ item }) => {
    if (item.type === 'date') {
      return (
        <View style={styles.dateSeparator}>
          <Text style={styles.dateText}>
            {formatDateHeader(item.date, item.fullDate)}
          </Text>
        </View>
      );
    }
    
    return (
      <OrderCard
        order={item}
        onPress={() => handleOrderPress(item)}
        handleRetryOrder={handleRetryOrder}
      />
    );
  };

  // Helper function to format date header (using IST)
  const formatDateHeader = (dateString, fullDate = null) => {
    // Get current IST date for comparison using reliable timezone method
    const todayIST = new Date();
    const yesterdayIST = new Date(todayIST.getTime() - (24 * 60 * 60 * 1000));
    
    // Always use the full IST date object if available (preferred)
    let orderDateIST;
    if (fullDate) {
      // fullDate should already be correctly converted from groupOrdersByDate
      orderDateIST = fullDate;
    } else {
      // Fallback: Convert UTC string to IST using manual calculation (more reliable)
      const orderDateUTC = new Date(dateString);
      orderDateIST = new Date(orderDateUTC.getTime() + (5.5 * 60 * 60 * 1000));
    }
    
    // Create normalized date strings for comparison (YYYY-MM-DD format for accuracy)
    const formatDateToComparable = (date) => {
      // Use UTC methods to avoid timezone shifts in comparison
      const utc = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
      const year = utc.getFullYear();
      const month = String(utc.getMonth() + 1).padStart(2, '0');
      const day = String(utc.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    
    const orderDateStr = formatDateToComparable(orderDateIST);
    const todayDateStr = formatDateToComparable(todayIST);
    const yesterdayDateStr = formatDateToComparable(yesterdayIST);
    
    // ENHANCED Debug logging with more details
    console.log('🗓️ TIMEZONE-FIXED Date comparison debug:', {
      currentTimeUTC: new Date().toISOString(),
      orderDateString: dateString,
      orderDateIST: orderDateIST.toString(),
      orderDateStr: orderDateStr,
      todayIST: todayIST.toString(),
      todayDateStr: todayDateStr,
      yesterdayIST: yesterdayIST.toString(),
      yesterdayDateStr: yesterdayDateStr,
      isToday: orderDateStr === todayDateStr,
      isYesterday: orderDateStr === yesterdayDateStr,
      usingFullDate: !!fullDate,
      // Additional debugging for timezone offset
      orderTimezoneOffset: orderDateIST.getTimezoneOffset(),
      todayTimezoneOffset: todayIST.getTimezoneOffset()
    });
    
    // PRIORITY CHECK: First check if it's today
    if (orderDateStr === todayDateStr) {
      console.log('✅ Date identified as TODAY');
      return 'Today';
    }
    
    // Then check if it's yesterday  
    if (orderDateStr === yesterdayDateStr) {
      console.log('✅ Date identified as YESTERDAY');
      return 'Yesterday';
    }
    
    // For any other date, show the formatted date
    console.log('✅ Date identified as OTHER:', orderDateStr);
    return orderDateIST.toLocaleDateString('en-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const renderEmptyState = () => {
    let message = '';
    let subMessage = '';
    
    switch (selectedTab) {
      case 'pending':
        message = 'No pending orders';
        subMessage = 'Your pending orders will appear here';
        break;
      case 'completed':
        message = 'No completed orders';
        subMessage = 'Your completed orders will appear here';
        break;
      case 'failed':
        message = 'No failed orders';
        subMessage = 'Great! All your payments have been successful';
        break;
      default:
        message = 'No orders found';
    }

    return (
      <View style={styles.emptyState}>
        <Text style={styles.emptyStateText}>{message}</Text>
        <Text style={styles.emptyStateSubText}>{subMessage}</Text>
      </View>
    );
  };

  if ((loading || authLoading) && !refreshing) {
    return (
      <SafeAreaView style={styles.container}>
        <EnhancedOrdersLoader 
          size="large" 
          text={authLoading ? 'Authenticating user...' : 'Fetching your order history...'}
        />
        <BottomNavigation navigation={navigation} currentRoute="Orders" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Title style={styles.title}>My Orders</Title>
      </View>

      <View style={styles.tabContainer}>
        <SegmentedButtons
          value={selectedTab}
          onValueChange={setSelectedTab}
          buttons={[
            {
              value: 'pending',
              label: `Pending (${pendingOrders.length})`,
              icon: 'clock-outline',
            },
            {
              value: 'completed',
              label: `Completed (${completedOrders.length})`,
              icon: 'check-circle-outline',
            },
            {
              value: 'failed',
              label: `Failed (${failedOrders.length})`,
              icon: 'alert-circle-outline',
            },
          ]}
          style={styles.segmentedButtons}
        />
      </View>

      <FlatList
        data={groupOrdersByDate(currentOrders)}
        renderItem={renderOrderItem}
        keyExtractor={(item) => item.id || item.order_id?.toString() || Math.random().toString()}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={renderEmptyState}
      />

      {/* Bottom Navigation */}
      <BottomNavigation navigation={navigation} currentRoute="Orders" />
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
  header: {
    padding: spacing.md,
    paddingBottom: spacing.sm,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: 'bold',
    color: colors.text,
  },
  tabContainer: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  segmentedButtons: {
    backgroundColor: colors.surface,
  },
  listContainer: {
    padding: spacing.md,
    paddingTop: 0,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyStateText: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  emptyStateSubText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
    opacity: 0.7,
  },
  dateSeparator: {
    alignItems: 'center',
    marginVertical: spacing.md,
  },
  dateText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
    fontWeight: '500',
  },
});

export default OrdersScreen;
