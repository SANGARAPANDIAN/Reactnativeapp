import React, { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  RefreshControl,
  Alert,
  Dimensions,
} from 'react-native';
import {
  Text,
  Button,
  Card,
  Title,
  Paragraph,
  ActivityIndicator,
  Banner,
} from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Animatable from 'react-native-animatable';

import {
  fetchMenuStart,
  fetchMenuSuccess,
  fetchMenuFailure,
} from '../redux/slices/menuSlice';
import { menuAPI } from '../services';
import CategoryCard from '../components/CategoryCard';
import { theme, colors, spacing, fontSize } from '../constants/theme';
import { MENU_CATEGORIES, ERROR_MESSAGES } from '../constants/config';
import { getGreeting } from '../utils/helpers';
import { AnimatedView } from '../components/PremiumComponents';
import { EnhancedMenuLoader } from '../components/EnhancedLoaders';

const { width } = Dimensions.get('window');

const MenuScreen = ({ navigation }) => {
  const [refreshing, setRefreshing] = useState(false);
  const [inventorySubscription, setInventorySubscription] = useState(null);
  const [categoryData, setCategoryData] = useState([]);

  const dispatch = useDispatch();
  const { user, token } = useSelector(state => state.auth);
  const {
    dishes,
    inventoryAvailable,
    loading,
    error,
    lastUpdated,
  } = useSelector(state => state.menu);

  useEffect(() => {
    fetchMenu();
    
    // Set up real-time inventory updates
    setupRealtimeUpdates();
    
    // Cleanup subscription on unmount
    return () => {
      if (inventorySubscription) {
        inventorySubscription.unsubscribe();
      }
    };
  }, []);

  // Update category data when dishes change
  useEffect(() => {
    updateCategoryData();
  }, [dishes]);

  const updateCategoryData = () => {
    // Create categories from actual dishes data instead of hardcoded MENU_CATEGORIES
    const categoryMap = new Map();
    
    dishes.forEach(dish => {
      const categoryName = dish.category?.dish_category_name || 'Other';
      
      if (!categoryMap.has(categoryName)) {
        categoryMap.set(categoryName, {
          name: categoryName,
          dishCount: 0,
          totalQuantity: 0,
          dishes: [],
        });
      }
      
      const category = categoryMap.get(categoryName);
      category.dishCount += 1;
      category.totalQuantity += (dish.quantity || 0);
      category.dishes.push(dish);
    });

    // Convert map to array and sort by name
    const categoryStats = Array.from(categoryMap.values()).sort((a, b) => a.name.localeCompare(b.name));
    
    setCategoryData(categoryStats);
  };

  const setupRealtimeUpdates = () => {
    try {
      const subscription = menuAPI.subscribeToInventoryUpdates((payload) => {
        console.log('🔄 Real-time inventory update received:', payload);
        // Refresh menu data when inventory changes
        checkInventoryStatus();
      });
      
      if (subscription) {
        setInventorySubscription(subscription);
        console.log('✅ Real-time inventory subscription active');
      }
    } catch (error) {
      console.error('Failed to setup real-time updates:', error);
    }
  };

  const fetchMenu = async () => {
    try {
      dispatch(fetchMenuStart());
      console.log('🔍 Fetching menu from API...');
      const response = await menuAPI.getMenu();
      
      console.log('📡 API Response:', {
        success: response.success,
        dataLength: response.data?.length,
        responseKeys: Object.keys(response),
        firstDish: response.data?.[0]
      });
      
      if (response.success && response.data) {
        dispatch(fetchMenuSuccess({
          dishes: response.data || [],
          inventoryAvailable: true,
        }));
        console.log('📋 Menu loaded with', response.data?.length || 0, 'dishes');
      } else {
        dispatch(fetchMenuFailure(response.message || 'Failed to fetch menu'));
        console.error('❌ Menu fetch failed:', response.error || response);
      }
    } catch (error) {
      dispatch(fetchMenuFailure(error.message || 'Failed to fetch menu'));
      console.error('❌ Menu fetch error:', error);
    }
  };

  const checkInventoryStatus = async () => {
    try {
      const response = await menuAPI.getInventoryStatus();
      if (response.success) {
        dispatch(fetchMenuSuccess({
          dishes: response.dishes || dishes,
          inventoryAvailable: response.inventoryAvailable || false,
        }));
        console.log('🔄 Inventory status updated');
      }
    } catch (error) {
      console.log('Failed to check inventory status:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchMenu();
    setRefreshing(false);
  };

  const handleCategoryPress = (category) => {
    navigation.navigate('CategoryMenu', { category: category.name });
  };

  const renderCategoryCard = ({ item }) => (
    <CategoryCard
      category={item.name}
      dishCount={item.dishCount}
      totalQuantity={item.totalQuantity}
      onPress={() => handleCategoryPress(item)}
    />
  );

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Text style={styles.emptyStateText}>
        No menu categories available
      </Text>
      <Text style={styles.emptyStateSubtext}>
        Please check back later or contact support
      </Text>
    </View>
  );

  const renderInventoryBanner = () => {
    if (inventoryAvailable) return null;

    return (
      <Banner
        visible={true}
        icon="information"
        style={styles.banner}
      >
        <Text style={styles.bannerText}>
          {ERROR_MESSAGES.INVENTORY_UNAVAILABLE}
        </Text>
      </Banner>
    );
  };

  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.container}>
        <EnhancedMenuLoader 
          size="large" 
          text="Loading menu categories..."
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {renderInventoryBanner()}
      
      <AnimatedView animation="fadeInDown" duration={800} style={styles.header}>
        <Title style={styles.greeting}>
          {getGreeting()}, {user?.name || 'Student'}! 👋
        </Title>
        <Paragraph style={styles.subtitle}>
          Discover amazing dishes from our premium menu
        </Paragraph>
      </AnimatedView>

      <FlatList
        data={categoryData}
        renderItem={renderCategoryCard}
        keyExtractor={(item) => item.name}
        numColumns={2}
        contentContainerStyle={styles.categoriesContainer}
        columnWrapperStyle={styles.categoryRow}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[theme.colors.primary]}
            tintColor={theme.colors.primary}
          />
        }
        ListEmptyComponent={renderEmptyState}
      />

      {error && (
        <Card style={styles.errorCard}>
          <Card.Content>
            <Text style={styles.errorText}>{error}</Text>
          </Card.Content>
        </Card>
      )}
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
  greeting: {
    fontSize: fontSize.xl,
    fontWeight: 'bold',
    color: colors.text,
  },
  subtitle: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  categoriesContainer: {
    padding: spacing.md,
    paddingTop: spacing.sm,
  },
  categoryRow: {
    justifyContent: 'space-between',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    marginTop: spacing.xl,
  },
  emptyStateText: {
    fontSize: fontSize.lg,
    fontWeight: 'bold',
    color: colors.text,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  emptyStateSubtext: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  banner: {
    backgroundColor: colors.warning + '20',
    marginHorizontal: spacing.md,
    marginVertical: spacing.sm,
    borderRadius: 8,
  },
  bannerText: {
    color: colors.warning,
    fontSize: fontSize.sm,
  },
  errorCard: {
    margin: spacing.md,
    backgroundColor: colors.error + '10',
  },
  errorText: {
    color: colors.error,
    fontSize: fontSize.md,
    marginBottom: spacing.md,
  },
});

export default MenuScreen;
