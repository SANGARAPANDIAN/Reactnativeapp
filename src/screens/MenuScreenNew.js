import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  RefreshControl,
  Dimensions,
  TextInput,
  TouchableOpacity,
  Image,
  ScrollView,
} from 'react-native';
import {
  Text,
  Badge,
} from 'react-native-paper';
import { useDispatch, useSelector } from 'react-redux';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import * as Animatable from 'react-native-animatable';
import { MaterialCommunityIcons } from '@expo/vector-icons';

import {
  fetchMenuStart,
  fetchMenuSuccess,
  fetchMenuFailure,
} from '../redux/slices/menuSlice';
import { addToCart, updateQuantity } from '../redux/slices/cartSlice';
import { menuAPI } from '../services';
import BottomNavigation from '../components/BottomNavigation';
import { MenuLoader } from '../components/FoodActivityIndicator';
import { EnhancedMenuLoader } from '../components/EnhancedLoaders';
import quantitySyncService from '../services/quantitySyncService';
import { colors, spacing, fontSize, borderRadius } from '../constants/theme';
import { ERROR_MESSAGES } from '../constants/config';
import { showToast, handleError } from '../utils/toastUtils';

const { width } = Dimensions.get('window');

// Get greeting based on current time
const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
};

// Dish Card Component
const DishCard = ({ dish, onAddToCart, onQuantityChange, cartQuantity = 0 }) => {
  const imageUri = dish?.image_url || dish?.dish_image_url;
  const isInCart = cartQuantity > 0;
  const availableQuantity = dish?.quantity_available || dish?.available_quantity || dish?.quantity || 0;
  const isOutOfStock = availableQuantity === 0;
  
  return (
    <Animatable.View
      animation="fadeInUp"
      duration={600}
      style={styles.dishCard}
    >
      <View style={styles.cardImageContainer}>
        {imageUri ? (
          <Image
            source={{ uri: imageUri }}
            style={styles.cardImage}
            resizeMode="cover"
            defaultSource={require('../../assets/placeholder.png')}
          />
        ) : (
          <Image
            source={require('../../assets/placeholder.png')}
            style={styles.cardImage}
            resizeMode="cover"
          />
        )}
      </View>
      
      <View style={styles.cardContent}>
        <Text style={styles.dishName} numberOfLines={2}>
          {String(dish?.dish_name || dish?.name || 'Delicious Item')}
        </Text>
        
        <View style={styles.availabilityContainer}>
          <MaterialCommunityIcons 
            name="package-variant" 
            size={14} 
            color={isOutOfStock ? colors.error : colors.success} 
          />
          <Text style={[
            styles.availabilityText,
            isOutOfStock && { color: colors.error, fontWeight: 'bold' }
          ]}>
            {isOutOfStock ? 'Out of Stock' : `${availableQuantity} available`}
          </Text>
        </View>
        
        <View style={styles.cardFooter}>
          <View style={styles.priceContainer}>
            <MaterialCommunityIcons name="currency-inr" size={16} color={colors.primary} />
            <Text style={styles.price}>
              {String(dish?.dish_price || dish?.price || '0')}
            </Text>
          </View>
          
          <View style={styles.cartSection}>
            {isInCart && cartQuantity > 0 ? (
              // Show quantity controls when item is in cart
              <View style={styles.quantityControls}>
                <TouchableOpacity
                  style={styles.quantityButton}
                  onPress={() => onQuantityChange && onQuantityChange(dish.dish_id || dish.id, cartQuantity - 1)}
                >
                  <MaterialCommunityIcons 
                    name="minus" 
                    size={16} 
                    color={colors.primary} 
                  />
                </TouchableOpacity>
                <View style={styles.quantityDisplay}>
                  <Text style={styles.quantityText}>{String(cartQuantity || 0)}</Text>
                </View>
                <TouchableOpacity
                  style={styles.quantityButton}
                  onPress={() => onQuantityChange && onQuantityChange(dish.dish_id || dish.id, cartQuantity + 1)}
                  disabled={cartQuantity >= availableQuantity}
                >
                  <MaterialCommunityIcons 
                    name="plus" 
                    size={16} 
                    color={cartQuantity >= availableQuantity ? colors.gray : colors.primary} 
                  />
                </TouchableOpacity>
              </View>
            ) : (
              // Show add to cart button when item is not in cart
              <TouchableOpacity
                style={[
                  styles.cartButton,
                  isOutOfStock && styles.cartButtonDisabled
                ]}
                onPress={() => !isOutOfStock && onAddToCart(dish)}
                disabled={isOutOfStock}
              >
                <MaterialCommunityIcons 
                  name={isOutOfStock ? "cart-remove" : "cart-plus"} 
                  size={18} 
                  color={isOutOfStock ? colors.error : colors.white} 
                />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Animatable.View>
  );
};

const MenuScreen = ({ navigation }) => {
  const [refreshing, setRefreshing] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [categories, setCategories] = useState(['All']);
  const [filteredDishes, setFilteredDishes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isMounted, setIsMounted] = useState(true);
  const [syncStatus, setSyncStatus] = useState(null);
  
  // Refs to prevent excessive re-renders
  const lastFilterRef = useRef({ dishes: [], category: '', search: '' });
  const filterTimeoutRef = useRef(null);

  const dispatch = useDispatch();
  const { items: cartItems } = useSelector((state) => state.cart);
  const { user } = useSelector((state) => state.auth);
  const { dishes: reduxDishes, loading: menuLoading } = useSelector((state) => state.menu);

  // Use Redux dishes as the source of truth, fallback to local state during initial load
  const dishes = reduxDishes && reduxDishes.length > 0 ? reduxDishes : [];
  
  // Debug: Log when Redux dishes change (with reduced frequency)
  useEffect(() => {
    if (reduxDishes && reduxDishes.length > 0) {
      // Only log occasionally to prevent spam
      if (Math.random() < 0.2) { // 20% chance to log
        console.log(`🔄 Redux dishes updated: ${reduxDishes.length} dishes available`);
        
        // Log a few dish quantities for debugging (less frequently)
        const sampleDishes = reduxDishes.slice(0, 2);
        sampleDishes.forEach(dish => {
          console.log(`📊 Dish "${dish.name || dish.dish_name}": quantity = ${dish.quantity || dish.quantity_available || dish.available_quantity || 'unknown'}`);
        });
      }
    }
  }, [reduxDishes]);

  // Get cart quantity for a specific dish
  const getCartQuantity = useCallback((dishId) => {
    const cartItem = cartItems.find(item => item.id === dishId);
    return cartItem ? cartItem.quantity : 0;
  }, [cartItems]);

  // Get total cart items count
  const totalCartItems = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  // Fetch menu data
  const fetchMenuData = async () => {
    try {
      setLoading(true);
      dispatch(fetchMenuStart());

      // Fetch dishes and categories
      const [dishesResponse, categoriesResponse] = await Promise.all([
        menuAPI.getDishes(),
        menuAPI.getCategories()
      ]);

      console.log('📊 API Responses received:', {
        dishesSuccess: dishesResponse?.success,
        dishesDataLength: dishesResponse?.data?.length,
        categoriesSuccess: categoriesResponse?.success,
        categoriesDataLength: categoriesResponse?.data?.length
      });

      if (dishesResponse.success && dishesResponse.data) {
        const dishesData = Array.isArray(dishesResponse.data) ? dishesResponse.data : [];
        
        // Dispatch to Redux with the expected payload structure
        dispatch(fetchMenuSuccess({
          dishes: dishesData,
          inventoryAvailable: dishesData.length > 0 // Set to true if we have dishes
        }));
        
        // Set initial filtered dishes from Redux data
        setFilteredDishes(dishesData);
        
        console.log(`✅ Loaded ${dishesData.length} dishes to Redux store`);
      } else {
        console.warn('⚠️ No dishes data received from API');
        dispatch(fetchMenuSuccess({
          dishes: [],
          inventoryAvailable: false
        }));
        setFilteredDishes([]);
      }

      if (categoriesResponse.success && categoriesResponse.data) {
        const categoriesData = Array.isArray(categoriesResponse.data) ? categoriesResponse.data : [];
        const categoryNames = ['All', ...categoriesData.map(cat => cat.dish_category_name || cat.name || cat.category_name).filter(Boolean)];
        setCategories(categoryNames);
      } else {
        // Fallback: extract categories from dishes
        const dishesData = Array.isArray(dishesResponse.data) ? dishesResponse.data : [];
        const categorySet = new Set(['All']);
        
        dishesData.forEach(dish => {
          if (!dish) return;
          
          try {
            const dishCategory = dish.dish_category || dish.category || null;
            
            if (dishCategory) {
              if (typeof dishCategory === 'object') {
                const categoryName = dishCategory.dish_category_name || dishCategory.name || dishCategory.category_name;
                if (categoryName) categorySet.add(categoryName);
              } else if (typeof dishCategory === 'string' && dishCategory.trim()) {
                categorySet.add(dishCategory.trim());
              }
            }
          } catch (error) {
            console.warn('Error extracting category from dish:', error, dish);
          }
        });
        
        setCategories(Array.from(categorySet));
      }

    } catch (error) {
      console.error('Menu fetch error:', error);
      dispatch(fetchMenuFailure(error.message));
      await handleError(error, ERROR_MESSAGES.NETWORK_ERROR);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchMenuData();
    setRefreshing(false);
  };

  const handleAddToCart = (dish) => {
    console.log('Adding to cart - dish data:', JSON.stringify(dish, null, 2)); // Debug log
    
    // Check if dish is available
    const availableQuantity = dish?.quantity_available || dish?.available_quantity || dish?.quantity || 0;
    if (availableQuantity === 0) {
      showToast.warning('This item is currently not available.', 'Out of Stock');
      return;
    }
    
    // Extract category information properly with ID preservation
    let category = null; 
    if (dish.category && dish.category.dish_category_name) {
      // From database relation - preserve the whole category object with ID
      category = {
        dish_category_id: dish.category.dish_category_id,
        dish_category_name: dish.category.dish_category_name,
        id: dish.category.dish_category_id, // Also store as 'id' for compatibility
        name: dish.category.dish_category_name // Also store as 'name' for compatibility
      };
    } else if (dish.dish_category_id) {
      // Direct property - create category object from dish data
      category = {
        dish_category_id: dish.dish_category_id,
        dish_category_name: dish.dish_category_name || 'Unknown Category',
        id: dish.dish_category_id,
        name: dish.dish_category_name || 'Unknown Category'
      };
    } else if (dish.category && typeof dish.category === 'string') {
      // String category - default to Food category
      category = dish.category;
    } else {
      // Fallback
      category = { dish_category_name: 'Food', name: 'Food' };
    }
    
    console.log('🏷️ Processed category for cart:', category);
    
    const cartItem = {
      id: dish.dish_id || dish.id,
      name: dish.dish_name || dish.name,
      price: parseFloat(dish.dish_price || dish.price || 0),
      quantity: 1,
      image: dish.image_url || dish.dish_image_url,
      category: category,
      isVeg: dish.is_veg || dish.isVeg || false,
      quantity_available: availableQuantity,
      available_quantity: availableQuantity,
      stock: availableQuantity,
      available: availableQuantity
    };
    
    console.log('Dispatching cart item:', JSON.stringify(cartItem, null, 2)); // Debug log
    
    dispatch(addToCart(cartItem));
  };

  const handleQuantityChange = (dishId, newQuantity) => {
    if (newQuantity === 0) {
      dispatch(updateQuantity({ id: dishId, quantity: 0 }));
    } else {
      dispatch(updateQuantity({ id: dishId, quantity: newQuantity }));
    }
  };

  // Filter dishes based on category and search - now uses Redux dishes with optimization
  useEffect(() => {
    if (!isMounted || !Array.isArray(dishes)) {
      return;
    }

    // Prevent unnecessary filtering if inputs haven't changed significantly
    const currentInputs = {
      dishCount: dishes.length,
      category: selectedCategory,
      search: searchText.trim()
    };
    
    // Simple comparison to prevent excessive filtering
    const lastInputs = lastFilterRef.current;
    if (lastInputs.dishCount === currentInputs.dishCount && 
        lastInputs.category === currentInputs.category && 
        lastInputs.search === currentInputs.search) {
      return; // Skip filtering if nothing important has changed
    }
    
    lastFilterRef.current = currentInputs;
    
    // Debounce filtering to prevent excessive calls during rapid updates
    if (filterTimeoutRef.current) {
      clearTimeout(filterTimeoutRef.current);
    }
    
    filterTimeoutRef.current = setTimeout(() => {
      let filtered = [...dishes];

      if (selectedCategory !== 'All') {
        filtered = filtered.filter(dish => {
          if (!dish) return false;
          
          try {
            const dishCategory = dish.dish_category || dish.category || null;
            
            // Handle object category
            if (dishCategory && typeof dishCategory === 'object' && dishCategory !== null) {
              const categoryName = dishCategory.dish_category_name || dishCategory.name || dishCategory.category_name || '';
              return categoryName === selectedCategory;
            }
            // Handle string category
            if (dishCategory && typeof dishCategory === 'string') {
              return dishCategory === selectedCategory;
            }
            
            return false;
          } catch (error) {
            console.warn('Error filtering dish:', error, dish);
            return false;
          }
        });
      }

      if (searchText && searchText.trim()) {
        const trimmedSearch = searchText.trim();
        
        // First, always try name/description search regardless of input type
        const nameMatches = filtered.filter(dish => {
          if (!dish) return false;
          
          try {
            const name = dish.dish_name || dish.name || '';
            const description = dish.description || '';
            const searchLower = trimmedSearch.toLowerCase();
            
            // Enhanced search with multiple matching strategies
            return (
              // Exact match (highest priority)
              name.toLowerCase() === searchLower ||
              // Starts with match (high priority)
              name.toLowerCase().startsWith(searchLower) ||
              // Contains match (medium priority)
              name.toLowerCase().includes(searchLower) ||
              // Description match (lower priority)
              description.toLowerCase().includes(searchLower) ||
              // Word boundary match (for partial words like "7" matching "7Up")
              name.toLowerCase().split(/\s+/).some(word => 
                word.startsWith(searchLower) || word.includes(searchLower)
              )
            );
          } catch (error) {
            console.warn('Error searching dish:', error, dish);
            return false;
          }
        });
        
        // If we found name matches, use them
        if (nameMatches.length > 0) {
          filtered = nameMatches;
        } else {
          // Only try price search if no name matches found and input looks like a reasonable price
          const isLikelyPrice = /^\d+\.?\d*$/.test(trimmedSearch) && 
                               parseFloat(trimmedSearch) >= 1 && 
                               parseFloat(trimmedSearch) <= 10000; // Reasonable price range
          
          if (isLikelyPrice) {
            const searchPrice = parseFloat(trimmedSearch);
            const priceMatches = filtered.filter(dish => {
              const dishPrice = parseFloat(dish.price || dish.dish_price || 0);
              // Allow exact match or within ±0.5 range for price flexibility
              return Math.abs(dishPrice - searchPrice) < 0.5 || dishPrice === searchPrice;
            });
            
            // Use price matches if found, otherwise keep empty results
            filtered = priceMatches;
          } else {
            // No matches found for non-price search
            filtered = [];
          }
        }
      }

      if (isMounted) {
        setFilteredDishes(filtered);
        
        // Reduced frequency debug logging
        if (dishes.length > 0 && Math.random() < 0.1) { // Only log 10% of the time
          console.log(`🔄 UI updated with ${filtered.length} filtered dishes from ${dishes.length} total dishes`);
        }
      }
    }, 150); // 150ms debounce to prevent excessive updates
    
    // Cleanup timeout on unmount
    return () => {
      if (filterTimeoutRef.current) {
        clearTimeout(filterTimeoutRef.current);
      }
    };
  }, [dishes, selectedCategory, searchText, isMounted]); // Keep necessary dependencies but optimize execution

  const handleSearch = useCallback((text) => {
    if (!isMounted) return;
    setSearchText(text);
    // Filtering will happen automatically via useEffect
  }, [isMounted]);

  const handleCategoryPress = useCallback((category) => {
    if (!isMounted) return;
    setSelectedCategory(category);
    // Filtering will happen automatically via useEffect
  }, [isMounted]);

  useEffect(() => {
    // First fetch menu data
    fetchMenuData().then(() => {
      console.log('🍽️ Menu data loaded, initializing sync service...');
      
      // Set dispatch function for the sync service
      quantitySyncService.setDispatch(dispatch);
      
      // Small delay to ensure Redux store is updated
      setTimeout(() => {
        // Initialize quantity sync service for real-time updates
        quantitySyncService.initialize();
        
        // Update sync status
        const status = quantitySyncService.getStatus();
        setSyncStatus(status);
      }, 1000); // 1 second delay
      
    }).catch(error => {
      console.error('❌ Failed to load menu data:', error);
      
      // Still try to initialize sync service even if initial fetch fails
      console.log('🔄 Initializing sync service despite fetch failure...');
      quantitySyncService.setDispatch(dispatch);
      
      setTimeout(() => {
        quantitySyncService.initialize();
      }, 2000);
    });
    
    // Set up periodic status updates
    const statusInterval = setInterval(() => {
      const currentStatus = quantitySyncService.getStatus();
      setSyncStatus(currentStatus);
    }, 10000); // Update every 10 seconds
    
    return () => {
      setIsMounted(false);
      clearInterval(statusInterval);
      
      // Cleanup filter timeout
      if (filterTimeoutRef.current) {
        clearTimeout(filterTimeoutRef.current);
      }
      
      // Cleanup quantity sync when component unmounts
      quantitySyncService.cleanup();
    };
  }, []); // Remove dispatch dependency to prevent infinite loop

  // Handle navigation focus to ensure component is still mounted
  useFocusEffect(
    useCallback(() => {
      setIsMounted(true);
      
      // Activate fast sync when menu screen is focused (user actively viewing)
      quantitySyncService.activateFastSync();
      
      return () => {
        setIsMounted(false);
        // Switch to normal sync when leaving menu screen
        quantitySyncService.activateNormalSync();
      };
    }, [])
  );

  const renderDishItem = ({ item }) => {
    if (!item || !isMounted) return null;
    
    try {
      return (
        <DishCard
          key={item.dish_id || item.id || `dish-${Math.random()}`}
          dish={item}
          onAddToCart={handleAddToCart}
          onQuantityChange={handleQuantityChange}
          cartQuantity={getCartQuantity(item.dish_id || item.id)}
        />
      );
    } catch (error) {
      console.warn('Error rendering dish item:', error, item);
      return null;
    }
  };

  const renderCategoryItem = ({ item }) => {
    if (!isMounted || !item) return null;
    
    try {
      return (
        <TouchableOpacity
          style={[
            styles.categoryChip,
            selectedCategory === item && styles.selectedCategoryChip
          ]}
          onPress={() => handleCategoryPress(item)}
        >
          <Text style={[
            styles.categoryText,
            selectedCategory === item && styles.selectedCategoryText
          ]}>
            {String(item || 'Unknown')}
          </Text>
        </TouchableOpacity>
      );
    } catch (error) {
      console.warn('Error rendering category item:', error, item);
      return null;
    }
  };

  if (loading || menuLoading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <EnhancedMenuLoader 
          size="xlarge" 
          text="Discovering delicious dishes..."
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header with App Name/Logo and Profile - FIXED */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.logoContainer}>
            <Image 
              source={require('../../assets/logo2.png')} 
              style={styles.logoIcon}
              resizeMode="contain"
            />
            {/* <Text style={styles.appName}>Cravio</Text> */}
          </View>
        </View>
        <TouchableOpacity 
          style={styles.profileButton}
          onPress={() => navigation.navigate('Profile')}
        >
          <MaterialCommunityIcons name="account-circle" size={32} color={colors.primary} />
        </TouchableOpacity>
        
        {/* Sync Status Indicator */}
        {syncStatus && (
          <View style={[styles.syncIndicator, syncStatus.isActive && styles.syncActive]}>
            <MaterialCommunityIcons 
              name="sync" 
              size={12} 
              color={syncStatus.isActive ? colors.success : colors.textSecondary} 
            />
          </View>
        )}
      </View>

      {/* Scrollable Content */}
      <View style={styles.scrollableContent}>
        {/* Greeting */}
        <View style={styles.greetingContainer}>
          <Text style={styles.greetingText}>
            {String(getGreeting())}, {String(user?.name || user?.username || 'Guest')}!
          </Text>
        </View>

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <View style={styles.searchInputContainer}>
            <MaterialCommunityIcons name="magnify" size={20} color={colors.textSecondary} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search dishes..."
              value={searchText}
              onChangeText={handleSearch}
              placeholderTextColor={colors.textSecondary}
            />
            {searchText.length > 0 && (
              <TouchableOpacity 
                onPress={() => setSearchText('')}
                style={styles.clearSearchButton}
              >
                <MaterialCommunityIcons name="close-circle" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Categories */}
        <View style={styles.categoriesContainer}>
          <FlatList
            data={categories}
            renderItem={renderCategoryItem}
            keyExtractor={(item, index) => `category-${index}-${item}`}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoriesList}
          />
        </View>

        {/* Search Results Indicator */}
        {/* {searchText.trim().length > 0 && (
          <View style={styles.searchResultsContainer}>
            <Text style={styles.searchResultsText}>
              {filteredDishes.length === 0 
                ? `No results found for "${searchText.trim()}"` 
                : `${filteredDishes.length} dish${filteredDishes.length !== 1 ? 'es' : ''} found for "${searchText.trim()}"`
              }
            </Text>
          </View>
        )} */}

        {/* Dishes Grid */}
        <FlatList
          data={filteredDishes}
          renderItem={renderDishItem}
          keyExtractor={(item, index) => `dish-${item?.dish_id || item?.id || index}`}
          numColumns={2}
          contentContainerStyle={styles.dishList}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          columnWrapperStyle={styles.dishRow}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="food-off" size={48} color={colors.textSecondary} />
              <Text style={styles.emptyText}>
                {searchText.trim().length > 0 
                  ? `No dishes found matching "${searchText.trim()}"` 
                  : "No dishes found"
                }
              </Text>
              {searchText.trim().length > 0 && (
                <Text style={styles.emptySubtext}>
                  Try searching with different keywords or clear your search
                </Text>
              )}
            </View>
          }
        />
      </View>

      {/* Enhanced Bottom Navigation */}
      <BottomNavigation navigation={navigation} currentRoute="Menu" />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollableContent: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  loadingText: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
  
  // Header Styles
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.background,
    elevation: 2,
    shadowColor: colors.black,
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    height: 60,
  },
  headerLeft: {
    flex: 1,
  },
  logoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoIcon: {
    width: 90,
    height: 60,
    marginRight: 0,
  },
  appName: {
    fontSize: fontSize.lg,
    fontWeight: 'bold',
    color: colors.primary,
    marginLeft: spacing.xs,
  },
  profileButton: {
    padding: spacing.xs,
    borderRadius: borderRadius.round,
    backgroundColor: colors.surface,
  },
  syncIndicator: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    shadowColor: colors.black,
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  syncActive: {
    backgroundColor: colors.success + '20', // 20% opacity
  },
  
  // Greeting Styles
  greetingContainer: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  greetingText: {
    fontSize: fontSize.md,
    color: colors.text,
    fontWeight: '600',
  },
  
  // Search Styles
  searchContainer: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    marginVertical: spacing.sm,
    alignItems: 'center',
  },
  searchInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    elevation: 3,
    shadowColor: colors.black,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    flex: 1,
    fontSize: fontSize.md,
    color: colors.text,
    marginLeft: spacing.xs,
    paddingVertical: 0,
  },
  clearSearchButton: {
    padding: spacing.xs,
    marginLeft: spacing.xs,
  },
  searchResultsContainer: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    backgroundColor: colors.surface,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchResultsText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  
  // Categories Styles
  categoriesContainer: {
    marginBottom: spacing.sm,
    backgroundColor: colors.background,
    paddingVertical: spacing.xs,
  },
  categoriesList: {
    paddingHorizontal: spacing.md,
  },
  categoryChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginRight: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.round,
    elevation: 2,
    shadowColor: colors.black,
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    borderWidth: 1,
    borderColor: colors.border,
    minWidth: 60,
    alignItems: 'center',
  },
  selectedCategoryChip: {
    backgroundColor: colors.primary,
    elevation: 4,
    borderColor: colors.primary,
    shadowOpacity: 0.2,
  },
  categoryText: {
    fontSize: fontSize.xs,
    color: colors.textSecondary,
    fontWeight: '600',
    textAlign: 'center',
  },
  selectedCategoryText: {
    color: colors.white,
    fontWeight: 'bold',
  },
  
  // Dish List Styles
  dishList: {
    paddingHorizontal: spacing.sm,
    paddingBottom: 120, // Space for bottom navigation
  },
  dishRow: {
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
  },
  
  // Dish Card Styles
  dishCard: {
    width: (width - spacing.md * 2) / 2 - spacing.xs,
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    marginBottom: spacing.md,
    elevation: 4,
    shadowColor: colors.black,
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  cardImageContainer: {
    width: '100%',
    height: 120,
    backgroundColor: colors.lightGray,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cardContent: {
    padding: spacing.sm,
  },
  dishName: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.xs,
    lineHeight: fontSize.sm * 1.2,
  },
  availabilityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  availabilityText: {
    fontSize: fontSize.xs,
    color: colors.success,
    marginLeft: 4,
    fontWeight: '500',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  priceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  price: {
    fontSize: fontSize.sm,
    fontWeight: 'bold',
    color: colors.primary,
  },
  actionContainer: {
    alignItems: 'flex-end',
  },
  cartSection: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  quantityBadge: {
    position: 'absolute',
    top: -8,
    right: -2,
    backgroundColor: colors.success,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
    elevation: 3,
    shadowColor: colors.black,
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    borderWidth: 1,
    borderColor: colors.white,
  },
  quantityBadgeText: {
    color: colors.white,
    fontSize: fontSize.xs,
    fontWeight: 'bold',
    textAlign: 'center',
    lineHeight: fontSize.xs + 2,
  },
  cartButton: {
    backgroundColor: colors.primary,
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    shadowColor: colors.black,
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  cartButtonInCart: {
    backgroundColor: colors.success,
    elevation: 3,
    shadowOpacity: 0.3,
  },
  cartButtonDisabled: {
    backgroundColor: '#cccccc',
    elevation: 1,
    shadowOpacity: 0.1,
  },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingHorizontal: 4,
    paddingVertical: 2,
    elevation: 1,
    shadowColor: colors.black,
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  quantityButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.white,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 1,
  },
  quantityDisplay: {
    paddingHorizontal: 12,
    paddingVertical: 2,
  },
  quantityText: {
    fontSize: fontSize.sm,
    fontWeight: 'bold',
    color: colors.text,
    textAlign: 'center',
    minWidth: 20,
  },
  
  // Empty State
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyText: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  emptySubtext: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  
  // End of styles
});

export default MenuScreen;
