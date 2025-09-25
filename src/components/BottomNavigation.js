import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { Badge, Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSelector } from 'react-redux';
import { colors, spacing, borderRadius, fontSize } from '../constants/theme';

const BottomNavigation = ({ navigation, currentRoute }) => {
  const { items } = useSelector((state) => state.cart);
  const totalCartItems = Array.isArray(items) 
    ? items.reduce((sum, item) => sum + (Number(item?.quantity) || 0), 0) 
    : 0;

  const navItems = [
    { name: 'Menu', icon: 'home', route: 'Menu', label: 'Home' },
    { name: 'Profile', icon: 'account', route: 'Profile', label: 'Profile' },
    { name: 'QRScanner', icon: 'qrcode-scan', route: 'QRScanner', label: 'Scan', isFloating: true },
    { name: 'Orders', icon: 'newspaper', route: 'Orders', label: 'Orders' },
    { name: 'Cart', icon: 'cart', route: 'Cart', label: 'Cart', badge: totalCartItems },
  ];

  const handleNavPress = (route) => {
    if (currentRoute !== route) {
      navigation.navigate(route);
    }
  };

  const isActive = (route) => currentRoute === route;

  return (
    <View style={styles.bottomNavigation}>
      {navItems.map((item) => {
        const active = isActive(item.route);
        
        if (item.isFloating) {
          return (
            <TouchableOpacity
              key={item.name}
              style={[
                styles.floatingQRButton,
                active && styles.activeFloatingButton
              ]}
              onPress={() => handleNavPress(item.route)}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons
                name={item.icon}
                size={28}
                color={active ? colors.white : colors.white}
              />
            </TouchableOpacity>
          );
        }

        return (
          <TouchableOpacity
            key={item.name}
            style={styles.navButton}
            onPress={() => handleNavPress(item.route)}
            activeOpacity={0.7}
          >
            <View style={[
              styles.navIconContainer,
              active && styles.activeNavIcon
            ]}>
              <MaterialCommunityIcons
                name={item.icon}
                size={24}
                color={active ? colors.white : colors.white}
              />
              {active && <View style={styles.activeIndicator} />}
              {item.badge !== undefined && item.badge > 0 && (
                <Badge style={styles.cartBadge} size={16}>
                  {Number(item.badge) > 99 ? '99+' : String(Number(item.badge) || 0)}
                </Badge>
              )}
            </View>
            <Text style={[
              styles.navLabel,
              active && styles.activeNavLabel
            ]}>
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  bottomNavigation: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 80,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    elevation: 8,
    shadowColor: colors.black,
    shadowOffset: {
      width: 0,
      height: -4,
    },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  navButton: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingVertical: spacing.xs,
  },
  navIconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 40,
    height: 32,
    borderRadius: borderRadius.md,
    position: 'relative',
    marginBottom: 2,
  },
  activeNavIcon: {
    backgroundColor: colors.white + '20',
  },
  activeIndicator: {
    position: 'absolute',
    top: -4,
    width: 20,
    height: 3,
    backgroundColor: colors.white,
    borderRadius: 2,
  },
  navLabel: {
    fontSize: fontSize.xs,
    color: colors.white + 'CC',
    fontWeight: '500',
    marginTop: 2,
  },
  activeNavLabel: {
    color: colors.white,
    fontWeight: 'bold',
  },
  floatingQRButton: {
    backgroundColor: colors.primaryDark,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 12,
    shadowColor: colors.black,
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    marginTop: -28,
    borderWidth: 4,
    borderColor: colors.background,
  },
  activeFloatingButton: {
    backgroundColor: colors.white,
    borderColor: colors.primary,
    borderWidth: 3,
  },
  cartBadge: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: colors.error,
    color: colors.white,
    fontSize: 10,
    fontWeight: 'bold',
  },
});

export default BottomNavigation;
