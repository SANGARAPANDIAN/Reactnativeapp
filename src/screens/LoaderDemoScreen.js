import React from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { Text, Card, Divider } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';

import FoodActivityIndicator, { 
  MenuLoader, 
  OrderLoader, 
  CartLoader, 
  PaymentLoader 
} from '../components/FoodActivityIndicator';
import { ChefLoader, PizzaOvenLoader } from '../components/AdvancedFoodLoaders';
import { ProfileLoader, OrdersLoader } from '../components/SpecializedLoaders';
import { 
  EnhancedAppLoader, 
  EnhancedProfileLoader, 
  EnhancedOrdersLoader, 
  EnhancedMenuLoader, 
  EnhancedCartLoader 
} from '../components/EnhancedLoaders';
import { useLoading } from '../contexts/LoadingContext';
import FoodLoader from '../components/FoodLoader';
import { colors, spacing, fontSize } from '../constants/theme';

const LoaderDemoScreen = () => {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <Text style={styles.title}>🍕 Food-Themed Loaders Demo</Text>
        <Text style={styles.subtitle}>Beautiful animated loaders for your food app</Text>

        {/* Basic Food Loaders */}
        <Card style={styles.card}>
          <Card.Content>
            <Text style={styles.cardTitle}>Basic Food Loaders</Text>
            <Divider style={styles.divider} />
            
            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Cooking Animation</Text>
              <FoodLoader type="cooking" size="medium" text="Preparing your meal..." />
            </View>

            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Pizza Animation</Text>
              <FoodLoader type="pizza" size="medium" text="Making fresh pizza..." />
            </View>

            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Burger Animation</Text>
              <FoodLoader type="burger" size="medium" text="Grilling your burger..." />
            </View>

            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Coffee Animation</Text>
              <FoodLoader type="coffee" size="medium" text="Brewing fresh coffee..." />
            </View>
          </Card.Content>
        </Card>

        {/* Advanced Loaders */}
        <Card style={styles.card}>
          <Card.Content>
            <Text style={styles.cardTitle}>Advanced Food Loaders</Text>
            <Divider style={styles.divider} />
            
            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Chef Animation</Text>
              <ChefLoader size="medium" text="Chef is preparing your order..." />
            </View>

            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Pizza Oven Animation</Text>
              <PizzaOvenLoader size="medium" text="Baking in wood-fired oven..." />
            </View>
          </Card.Content>
        </Card>

        {/* Enhanced Loaders */}
        <Card style={styles.card}>
          <Card.Content>
            <Text style={styles.cardTitle}>Enhanced Loaders 🚀</Text>
            <Divider style={styles.divider} />
            
            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Enhanced App Loader</Text>
              <View style={styles.miniLoaderContainer}>
                <EnhancedAppLoader text="Loading Craveo..." subText="Enhanced Experience" />
              </View>
            </View>

            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Enhanced Profile Loader</Text>
              <View style={styles.miniLoaderContainer}>
                <EnhancedProfileLoader size="medium" text="Setting up profile..." />
              </View>
            </View>

            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Enhanced Orders Loader</Text>
              <View style={styles.miniLoaderContainer}>
                <EnhancedOrdersLoader size="medium" text="Loading orders..." />
              </View>
            </View>

            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Enhanced Menu Loader</Text>
              <View style={styles.miniLoaderContainer}>
                <EnhancedMenuLoader size="medium" text="Loading menu..." />
              </View>
            </View>

            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Enhanced Cart Loader</Text>
              <View style={styles.miniLoaderContainer}>
                <EnhancedCartLoader size="medium" text="Adding to cart..." />
              </View>
            </View>
          </Card.Content>
        </Card>

        {/* Specialized Loaders */}
        <Card style={styles.card}>
          <Card.Content>
            <Text style={styles.cardTitle}>Original Loaders</Text>
            <Divider style={styles.divider} />
            
            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Profile Loader</Text>
              <ProfileLoader size="medium" text="Setting up your profile..." />
            </View>

            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Orders Loader</Text>
              <OrdersLoader size="medium" text="Loading your order history..." />
            </View>
          </Card.Content>
        </Card>

        {/* Pre-configured Loaders */}
        <Card style={styles.card}>
          <Card.Content>
            <Text style={styles.cardTitle}>Pre-configured Loaders</Text>
            <Divider style={styles.divider} />
            
            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Menu Loader</Text>
              <MenuLoader size="medium" />
            </View>

            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Order Loader</Text>
              <OrderLoader size="medium" />
            </View>

            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Cart Loader</Text>
              <CartLoader size="medium" />
            </View>

            <View style={styles.loaderSection}>
              <Text style={styles.loaderLabel}>Payment Loader</Text>
              <PaymentLoader size="medium" />
            </View>
          </Card.Content>
        </Card>

        {/* Different Sizes */}
        <Card style={styles.card}>
          <Card.Content>
            <Text style={styles.cardTitle}>Different Sizes</Text>
            <Divider style={styles.divider} />
            
            <View style={styles.sizeRow}>
              <View style={styles.sizeItem}>
                <Text style={styles.sizeLabel}>Small</Text>
                <FoodActivityIndicator type="cooking" size="small" text="" />
              </View>
              
              <View style={styles.sizeItem}>
                <Text style={styles.sizeLabel}>Medium</Text>
                <FoodActivityIndicator type="cooking" size="medium" text="" />
              </View>
              
              <View style={styles.sizeItem}>
                <Text style={styles.sizeLabel}>Large</Text>
                <FoodActivityIndicator type="cooking" size="large" text="" />
              </View>
              
              <View style={styles.sizeItem}>
                <Text style={styles.sizeLabel}>XLarge</Text>
                <FoodActivityIndicator type="cooking" size="xlarge" text="" />
              </View>
            </View>
          </Card.Content>
        </Card>

        {/* Usage Examples */}
        <Card style={styles.card}>
          <Card.Content>
            <Text style={styles.cardTitle}>Usage Examples</Text>
            <Divider style={styles.divider} />
            
            <Text style={styles.codeTitle}>Replace ActivityIndicator:</Text>
            <Text style={styles.codeText}>
              {`// Before:\n<ActivityIndicator size="large" color={colors.primary} />\n\n// After:\n<MenuLoader size="large" />`}
            </Text>
            
            <Text style={styles.codeTitle}>Custom Usage:</Text>
            <Text style={styles.codeText}>
              {`<FoodActivityIndicator \n  type="chef" \n  size="large" \n  text="Custom loading message..." \n/>`}
            </Text>
          </Card.Content>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContainer: {
    padding: spacing.md,
  },
  title: {
    fontSize: fontSize.xxl,
    fontWeight: 'bold',
    color: colors.text,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
    fontStyle: 'italic',
  },
  card: {
    marginBottom: spacing.lg,
    elevation: 3,
  },
  cardTitle: {
    fontSize: fontSize.lg,
    fontWeight: 'bold',
    color: colors.primary,
    marginBottom: spacing.sm,
  },
  divider: {
    marginBottom: spacing.md,
  },
  loaderSection: {
    alignItems: 'center',
    marginBottom: spacing.lg,
    paddingVertical: spacing.md,
  },
  miniLoaderContainer: {
    height: 200,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loaderLabel: {
    fontSize: fontSize.md,
    color: colors.text,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
  sizeRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  sizeItem: {
    alignItems: 'center',
    margin: spacing.sm,
  },
  sizeLabel: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  codeTitle: {
    fontSize: fontSize.md,
    fontWeight: 'bold',
    color: colors.text,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  codeText: {
    fontSize: fontSize.sm,
    color: colors.textSecondary,
    backgroundColor: colors.surface,
    padding: spacing.sm,
    borderRadius: 8,
    fontFamily: 'monospace',
    marginBottom: spacing.md,
  },
});

export default LoaderDemoScreen;
