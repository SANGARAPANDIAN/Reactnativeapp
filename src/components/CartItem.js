import React from 'react';
import { View, StyleSheet, Image } from 'react-native';
import {
  Card,
  Text,
  IconButton,
  Chip,
} from 'react-native-paper';

import { formatCurrency } from '../utils/helpers';
import { colors, spacing, fontSize, borderRadius } from '../constants/theme';

const CartItem = ({ item, onQuantityUpdate, onRemove, onOrderTypeChange, showOrderTypeChip = true }) => {
  if (!item) return null;
  
  console.log('CartItem received item:', JSON.stringify(item, null, 2)); // Debug log
  
  const {
    id,
    name,
    price,
    image,
    quantity,
    isVeg,
    category,
    orderType = 'dine-in', // Default to dine-in
  } = item;

  // Get category name with proper fallback and debug logging
  let categoryName = 'Food';
  console.log('CartItem category data:', { category, item_name: name }); // Debug log
  
  if (category) {
    if (typeof category === 'object') {
      if (category.dish_category_name) {
        categoryName = category.dish_category_name;
      } else if (category.name) {
        categoryName = category.name;
      }
    } else if (typeof category === 'string' && category !== '') {
      categoryName = category;
    }
  }
  
  console.log('Final category name:', categoryName); // Debug log

  const basePrice = price * quantity;
  const parcelCharge = orderType === 'parcel' ? 10 * quantity : 0;
  const totalPrice = basePrice + parcelCharge;

  const handleQuantityChange = (change) => {
    const newQuantity = quantity + change;
    if (newQuantity >= 0) {
      onQuantityUpdate(id, newQuantity);
    }
  };

  const handleOrderTypeToggle = () => {
    const newOrderType = orderType === 'dine-in' ? 'parcel' : 'dine-in';
    console.log(`Toggling order type for item ${id}: ${orderType} -> ${newOrderType}`);
    onOrderTypeChange(id, newOrderType);
  };

  console.log(`CartItem render - showOrderTypeChip: ${showOrderTypeChip}, orderType: ${orderType}, item:`, {id, name});

  return (
    <Card style={styles.card}>
      <View style={styles.cardContent}>
        <Image 
          source={image ? { uri: image } : require('../../assets/food1.jpg')} 
          style={styles.image} 
        />

        <View style={styles.contentContainer}>
          <View style={styles.header}>
            <View style={styles.titleContainer}>
              <Text style={styles.name} numberOfLines={2}>
                {name}
              </Text>
              <View style={styles.badgeContainer}>
                {/* Order Type Chip - Most prominent */}
                {showOrderTypeChip && (
                  <Chip
                    icon={orderType === 'dine-in' ? 'silverware-fork-knife' : 'package-variant'}
                    compact
                    style={[
                      styles.orderTypeBadge,
                      orderType === 'parcel' ? styles.parcelBadge : styles.dineInBadge
                    ]}
                    textStyle={[
                      orderType === 'parcel' ? styles.parcelBadgeText : styles.dineInBadgeText
                    ]}
                    onPress={handleOrderTypeToggle}
                    mode="flat"
                  >
                    {orderType === 'dine-in' ? 'Dine In' : 'Parcel (+₹10)'}
                  </Chip>
                )}
                {/* Category Badge */}
                <Chip
                  compact
                  style={[styles.categoryBadge]}
                  textStyle={styles.categoryBadgeText}
                  mode="outlined"
                >
                  {categoryName}
                </Chip>
                {/* Veg Badge */}
                {isVeg && (
                  <Chip
                    icon="leaf"
                    compact
                    style={[styles.vegBadge]}
                    textStyle={styles.badgeText}
                    mode="outlined"
                  >
                    Veg
                  </Chip>
                )}
              </View>
            </View>
            <IconButton
              icon="delete"
              size={20}
              iconColor={colors.error}
              onPress={() => onRemove(id)}
              style={styles.deleteButton}
            />
          </View>

          <View style={styles.footer}>
            <View style={styles.priceContainer}>
              <Text style={styles.unitPrice}>
                {formatCurrency(price)} each
              </Text>
              <Text style={styles.totalPrice}>
                {formatCurrency(totalPrice)}
              </Text>
            </View>

            <View style={styles.quantityContainer}>
              <IconButton
                icon="minus"
                size={20}
                onPress={() => handleQuantityChange(-1)}
                disabled={quantity <= 1}
                style={styles.quantityButton}
                iconColor={quantity <= 1 ? colors.gray : colors.primary}
              />
              <Text style={styles.quantityText}>{quantity}</Text>
              <IconButton
                icon="plus"
                size={20}
                onPress={() => handleQuantityChange(1)}
                style={styles.quantityButton}
                iconColor={colors.primary}
              />
            </View>
          </View>
        </View>
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  card: {
    marginVertical: spacing.xs,
    elevation: 2,
  },
  cardContent: {
    flexDirection: 'row',
    padding: spacing.md,
  },
  image: {
    width: 70,
    height: 70,
    borderRadius: borderRadius.md,
    backgroundColor: colors.lightGray,
    marginRight: spacing.md,
  },
  contentContainer: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.sm,
  },
  titleContainer: {
    flex: 1,
    marginRight: spacing.sm,
  },
  name: {
    fontSize: fontSize.md,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  badgeContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  categoryBadge: {
    backgroundColor: colors.primary + '20',
    marginRight: spacing.xs,
    marginBottom: spacing.xs,
  },
  vegBadge: {
    backgroundColor: colors.success + '20',
    marginRight: spacing.xs,
    marginBottom: spacing.xs,
  },
  categoryBadgeText: {
    fontSize: fontSize.xs,
    color: colors.primary,
    fontWeight: '500',
  },
  badgeText: {
    fontSize: fontSize.xs,
    color: colors.success,
    fontWeight: '500',
  },
  orderTypeBadge: {
    marginRight: spacing.xs,
    marginBottom: spacing.xs,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.2,
    shadowRadius: 1.41,
  },
  dineInBadge: {
    backgroundColor: colors.success,
  },
  parcelBadge: {
    backgroundColor: colors.warning,
  },
  dineInBadgeText: {
    fontSize: fontSize.xs,
    color: colors.white,
    fontWeight: 'bold',
  },
  parcelBadgeText: {
    fontSize: fontSize.xs,
    color: colors.white,
    fontWeight: 'bold',
  },
  deleteButton: {
    margin: 0,
    width: 32,
    height: 32,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priceContainer: {
    flex: 1,
  },
  unitPrice: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  totalPrice: {
    fontSize: fontSize.md,
    fontWeight: 'bold',
    color: colors.primary,
  },
  quantityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.xs,
  },
  quantityButton: {
    margin: 0,
    width: 36,
    height: 36,
  },
  quantityText: {
    fontSize: fontSize.md,
    fontWeight: 'bold',
    color: colors.text,
    marginHorizontal: spacing.sm,
    minWidth: 24,
    textAlign: 'center',
  },
});

export default CartItem;
