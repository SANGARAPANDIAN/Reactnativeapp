import supabase from '../config/supabaseClient';
import { store } from '../redux/store';
import { updateDishRealtime } from '../redux/slices/menuSlice';

class RealtimeService {
  constructor() {
    this.subscriptions = new Map();
    this.isEnabled = true;
  }

  /**
   * Subscribe to dish quantity changes
   */
  subscribeToDishUpdates() {
    try {
      console.log('🔄 Setting up real-time dish updates subscription...');
      
      const channel = supabase
        .channel('dish-quantity-updates')
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'dishes',
            filter: 'quantity=neq.null'
          },
          (payload) => {
            console.log('📦 Dish quantity updated in real-time:', payload);
            this.handleDishUpdate(payload);
          }
        )
        .subscribe((status) => {
          console.log('🔔 Dish subscription status:', status);
        });

      this.subscriptions.set('dishes', channel);
      return channel;
    } catch (error) {
      console.error('❌ Error setting up dish updates subscription:', error);
    }
  }

  /**
   * Subscribe to bill creation (alternative approach)
   */
  subscribeToBillCreation() {
    try {
      console.log('🧾 Setting up real-time bill creation subscription...');
      
      const channel = supabase
        .channel('bill-updates')
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'bill_table'
          },
          (payload) => {
            console.log('💰 New bill created, refreshing menu...');
            this.handleBillCreation(payload);
          }
        )
        .subscribe((status) => {
          console.log('🔔 Bill subscription status:', status);
        });

      this.subscriptions.set('bills', channel);
      return channel;
    } catch (error) {
      console.error('❌ Error setting up bill creation subscription:', error);
    }
  }

  /**
   * Handle real-time dish updates
   */
  handleDishUpdate(payload) {
    try {
      const { new: updatedDish, old: oldDish } = payload;
      
      // Only update if quantity actually changed
      if (updatedDish.quantity !== oldDish?.quantity) {
        console.log(`📊 Quantity changed for dish ${updatedDish.name}: ${oldDish?.quantity || 'unknown'} → ${updatedDish.quantity}`);
        
        // Dispatch to Redux store
        store.dispatch(updateDishRealtime(updatedDish));
        
        // Show notification if significant change
        if (this.isEnabled && Math.abs((updatedDish.quantity || 0) - (oldDish?.quantity || 0)) >= 1) {
          this.showQuantityUpdateNotification(updatedDish, oldDish);
        }
      }
    } catch (error) {
      console.error('❌ Error handling dish update:', error);
    }
  }

  /**
   * Handle bill creation (triggers menu refresh)
   */
  handleBillCreation(payload) {
    try {
      console.log('🔄 Bill created, triggering menu refresh...');
      // You could trigger a full menu refresh here if needed
      // This is a fallback approach in case dish updates don't work
    } catch (error) {
      console.error('❌ Error handling bill creation:', error);
    }
  }

  /**
   * Show notification for quantity changes
   */
  showQuantityUpdateNotification(newDish, oldDish) {
    try {
      const quantityDiff = (newDish.quantity || 0) - (oldDish?.quantity || 0);
      const action = quantityDiff > 0 ? 'increased' : 'decreased';
      const absChange = Math.abs(quantityDiff);
      
      console.log(`📢 ${newDish.name || 'Dish'} quantity ${action} by ${absChange}`);
      
      // You could show a toast notification here
      // toast.info(`${newDish.name} stock ${action} (${newDish.quantity} available)`, {
      //   duration: 3000,
      //   position: 'bottom-center'
      // });
    } catch (error) {
      console.error('❌ Error showing notification:', error);
    }
  }

  /**
   * Initialize all real-time subscriptions
   */
  initialize() {
    try {
      console.log('🚀 Initializing real-time service...');
      
      // Subscribe to dish updates (primary approach)
      this.subscribeToDishUpdates();
      
      // Subscribe to bill creation (backup approach)
      this.subscribeToBillCreation();
      
      console.log('✅ Real-time service initialized successfully');
    } catch (error) {
      console.error('❌ Error initializing real-time service:', error);
    }
  }

  /**
   * Clean up all subscriptions
   */
  cleanup() {
    try {
      console.log('🧹 Cleaning up real-time subscriptions...');
      
      for (const [name, channel] of this.subscriptions) {
        channel.unsubscribe();
        console.log(`✅ Unsubscribed from ${name}`);
      }
      
      this.subscriptions.clear();
    } catch (error) {
      console.error('❌ Error cleaning up subscriptions:', error);
    }
  }

  /**
   * Enable/disable real-time updates
   */
  setEnabled(enabled) {
    this.isEnabled = enabled;
    console.log(`🔔 Real-time notifications ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Check connection status
   */
  getStatus() {
    const status = {
      subscriptions: this.subscriptions.size,
      enabled: this.isEnabled,
      channels: Array.from(this.subscriptions.keys())
    };
    
    console.log('📊 Real-time service status:', status);
    return status;
  }
}

// Create singleton instance
const realtimeService = new RealtimeService();

export default realtimeService;
