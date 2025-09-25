import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Audio } from 'expo-av';
import * as Notifications from 'expo-notifications';
import { Alert, Vibration, Platform, DeviceEventEmitter, AppState } from 'react-native';
import supabase from '../config/supabaseClient';

class NotificationService {
  constructor() {
    this.sound = null;
    this.alarmInterval = null;
    this.isAlarmActive = false;
    this.notificationListener = null;
    this.responseListener = null;
    this.appStateListener = null;
    this.currentUserId = null;
    this.setupNotifications();
    this.setupNotificationListeners();
    this.setupAppStateListener();
  }

  async setupNotifications() {
    // Request notification permissions first
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.warn('❌ Notification permission not granted!');
      return false;
    }

    console.log('✅ Notification permissions granted');

    // Configure notification behavior for both foreground and background
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });

    // Configure notification channel for Android (high priority for alarms)
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('alarm-channel', {
        name: 'Food Ready Alarms',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 500, 200, 500, 200, 500],
        lightColor: '#FF4444',
        sound: 'default',
        enableVibrate: true,
        showBadge: true,
        enableLights: true,
        bypassDnd: true, // Bypass Do Not Disturb
      });
    }

    // Set up background task registration for iOS
    if (Platform.OS === 'ios') {
      // Register background modes in app.json: "background-modes": ["background-processing", "remote-notification"]
      console.log('📱 iOS notification setup complete');
    }

    return true;
  }

  setupNotificationListeners() {
    // Listen for notifications when app is foregrounded
    this.notificationListener = Notifications.addNotificationReceivedListener(notification => {
      console.log('🔔 Notification received:', notification);
      
      if (notification.request.content.data.type === 'alarm') {
        // Handle notification when app is in foreground
        const { notificationId, userId } = notification.request.content.data;
        console.log('📱 Alarm notification received in foreground');
      }
    });

    // Listen for notification responses (when user taps notification)
    this.responseListener = Notifications.addNotificationResponseReceivedListener(response => {
      console.log('👆 Notification tapped:', response);
      
      if (response.notification.request.content.data.type === 'alarm') {
        const { notificationId, userId } = response.notification.request.content.data;
        console.log('📱 User tapped alarm notification');
        
        // Mark as read when tapped
        this.markNotificationAsRead(notificationId, userId);
        
        // Stop any playing alarms
        this.stopAlarmSound();
        this.isAlarmActive = false;
      }
    });
  }

  setupAppStateListener() {
    this.appStateListener = AppState.addEventListener('change', (nextAppState) => {
      console.log('📱 App state changed to:', nextAppState);
      
      if (nextAppState === 'active' && this.currentUserId) {
        // App came to foreground, check for notifications immediately
        console.log('🔍 App became active, checking for alarms...');
        this.checkForAlarms(this.currentUserId);
      }
    });
  }

  async loadAlarmSound() {
    try {
      console.log('🔊 Loading alarm sound...');
      
      // You'll need to add your 5-second alarm sound file to assets/sounds/
      const { sound } = await Audio.Sound.createAsync(
        require('../../assets/sounds/alarm_tone.mp3'), // Add your alarm file here
        { 
          shouldPlay: false,
          isLooping: false,
          volume: 1.0
        }
      );
      
      this.sound = sound;
      console.log('✅ Alarm sound loaded successfully');
      return true;
    } catch (error) {
      console.error('❌ Failed to load alarm sound:', error);
      return false;
    }
  }

  async playAlarmSound() {
    try {
      if (!this.sound) {
        const loaded = await this.loadAlarmSound();
        if (!loaded) return false;
      }

      console.log('🔊 Playing alarm sound...');
      await this.sound.replayAsync();
      
      // Vibrate for 5 seconds (pattern: vibrate 500ms, pause 200ms, repeat)
      const pattern = [0, 500, 200, 500, 200, 500, 200, 500, 200, 500];
      Vibration.vibrate(pattern);
      
      return true;
    } catch (error) {
      console.error('❌ Failed to play alarm sound:', error);
      return false;
    }
  }

  async stopAlarmSound() {
    try {
      if (this.sound) {
        await this.sound.stopAsync();
      }
      Vibration.cancel();
      console.log('🔇 Alarm sound stopped');
    } catch (error) {
      console.error('❌ Failed to stop alarm sound:', error);
    }
  }

  async checkForAlarms(userId) {
    try {
      console.log(`🔔 Checking for alarms for user ${userId}...`);
      
      // Get user from SecureStore
      const userStr = await SecureStore.getItemAsync('userData');
      if (!userStr) {
        console.log('❌ No user found in SecureStore');
        return;
      }
      
      const user = JSON.parse(userStr);
      console.log('👤 User data from storage:', { user_id: user.user_id, user_type: user.user_type });
      
      // Check current user_type from database instead of cached data
      console.log('🔍 Checking current user_type from database...');
      const { data: currentUser, error: userError } = await supabase
        .from('user_table')
        .select('user_id, user_type')
        .eq('user_id', userId)
        .single();

      if (userError) {
        console.error('❌ Failed to fetch current user data:', userError);
        return;
      }

      console.log('👤 Current user data from DB:', { user_id: currentUser.user_id, user_type: currentUser.user_type });
      
      // Only check alarms for Girls Hostellers (user_type = 3)
      if (currentUser.user_type !== 3) {
        console.log('👤 Not a Girls Hosteller (user_type !== 3), skipping alarm check');
        return;
      }

      console.log('✅ User is a Girls Hosteller, proceeding with alarm check...');

      console.log('📡 Querying Supabase for notifications...');
      
      // Check if we have a valid session
      const { data: session } = await supabase.auth.getSession();
      console.log('🔐 Auth session:', session?.session ? 'Active' : 'No session');
      
      // Test Supabase connection first with better error handling
      console.log('🔗 Testing Supabase connection...');
      const { count, error: testError } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true });
      
      if (testError) {
        console.error('❌ Supabase connection test failed:', testError);
        console.log('🔧 Trying alternative authentication...');
        
        // If there's an auth issue, try to get a token from secure storage
        const token = await SecureStore.getItemAsync('userToken');
        if (token) {
          console.log('🎫 Found token in storage, setting auth header');
        }
        
        return;
      }
      
      console.log('✅ Supabase connection successful, table has', count, 'total records');
      
      // Fetch unread alarm notifications from Supabase directly
      // Note: Backend uses 'FOOD_READY_ALARM' as the type
      const { data: notifications, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .eq('type', 'FOOD_READY_ALARM')
        .eq('is_read', false)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('❌ Supabase error:', error);
        return;
      }

      console.log(`📋 Query result: ${notifications ? notifications.length : 0} notifications found`);
      
      if (notifications && notifications.length > 0) {
        console.log(`🚨 Found ${notifications.length} unread alarm notifications!`);
        console.log('📄 First notification:', notifications[0]);
        
        // Show the most recent alarm
        const alarm = notifications[0];
        this.showAlarmNotification(alarm);
      } else {
        console.log('📱 No unread alarm notifications found');
      }
    } catch (error) {
      console.error('❌ Error checking for alarms:', error);
    }
  }

  async sendPushNotification(alarmData) {
    try {
      console.log('📱 Sending push notification...');
      
      // Send local notification that works even when app is closed/backgrounded
      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title: '🍽️ Your Food is Ready!',
          body: `${alarmData.message}\n\nTap to acknowledge and stop the alarm.`,
          sound: 'default',
          priority: Notifications.AndroidImportance.MAX,
          vibrate: [0, 500, 200, 500, 200, 500],
          badge: 1,
          data: {
            notificationId: alarmData.id,
            userId: alarmData.user_id,
            type: 'alarm',
            action: 'alarm_notification'
          },
        },
        trigger: {
          seconds: 2, // Slight delay to ensure it shows
          channelId: 'alarm-channel',
        },
      });

      console.log('✅ Push notification scheduled with ID:', notificationId);
      
      // Also try to send immediate notification for background scenarios
      await Notifications.presentNotificationAsync({
        title: '🍽️ Your Food is Ready!',
        body: alarmData.message,
        data: {
          notificationId: alarmData.id,
          userId: alarmData.user_id,
          type: 'alarm'
        },
      });

      console.log('✅ Immediate notification presented');
    } catch (error) {
      console.error('❌ Failed to send push notification:', error);
    }
  }

  async showAlarmNotification(alarmData) {
    if (this.isAlarmActive) {
      console.log('🔔 Alarm already active, ignoring new alarm');
      return;
    }

    this.isAlarmActive = true;
    const { data } = alarmData;
    const alarmConfig = typeof data === 'string' ? JSON.parse(data) : data;

    console.log('🚨 Showing alarm notification:', alarmData.message);

    // Send push notification for background/closed app scenarios
    await this.sendPushNotification(alarmData);

    // Play alarm sound immediately
    await this.playAlarmSound();

    // Try to show custom alarm modal first
    let customModalShown = false;
    
    try {
      DeviceEventEmitter.emit('showAlarmModal', {
        alarmData,
        onAcknowledge: async () => {
          console.log('✅ User acknowledged alarm');
          await this.stopAlarm(alarmData.id);
          await this.markNotificationAsRead(alarmData.id, alarmData.user_id);
          DeviceEventEmitter.emit('hideAlarmModal');
        },
        onSnooze: () => {
          console.log('😴 User snoozed alarm');
          this.snoozeAlarm(alarmData, alarmConfig);
          DeviceEventEmitter.emit('hideAlarmModal');
        },
        onDismiss: () => {
          this.scheduleRepeatAlarm(alarmData, alarmConfig);
          DeviceEventEmitter.emit('hideAlarmModal');
        }
      });
      customModalShown = true;
      console.log('📱 Custom alarm modal event emitted');
    } catch (error) {
      console.error('❌ Failed to show custom modal:', error);
    }

    // Only show fallback alert if custom modal failed or after delay
    setTimeout(() => {
      if (this.isAlarmActive && !customModalShown) {
        console.log('🔄 Showing fallback alert');
        Alert.alert(
          '🍽️ Your Food is Ready!',
          `${alarmData.message}\n\n⏰ Please collect your food from the canteen.`,
          [
            {
              text: '✅ I\'m Coming!',
              onPress: async () => {
                console.log('✅ User acknowledged alarm (fallback)');
                await this.stopAlarm(alarmData.id);
                await this.markNotificationAsRead(alarmData.id, alarmData.user_id);
              }
            },
            {
              text: '😴 Snooze (5 min)',
              onPress: () => {
                console.log('😴 User snoozed alarm (fallback)');
                this.snoozeAlarm(alarmData, alarmConfig);
              }
            }
          ],
          { cancelable: false }
        );
      }
    }, 3000); // 3 second delay to ensure custom modal has time to show

    // Auto-stop alarm after 5 seconds if no response
    setTimeout(async () => {
      if (this.isAlarmActive) {
        await this.stopAlarmSound();
        // Schedule repeat after 1 minute if not acknowledged
        this.scheduleRepeatAlarm(alarmData, alarmConfig);
      }
    }, 5000);
  }

  async stopAlarm(notificationId) {
    this.isAlarmActive = false;
    await this.stopAlarmSound();
    
    if (this.alarmInterval) {
      clearTimeout(this.alarmInterval);
      this.alarmInterval = null;
    }

    console.log(`🔇 Alarm ${notificationId} stopped`);
  }

  scheduleRepeatAlarm(alarmData, alarmConfig) {
    const { repeat_after = 60, repeat_count = 2 } = alarmConfig;
    
    // Check if we've already repeated enough times
    const currentRepeats = alarmConfig.current_repeats || 0;
    if (currentRepeats >= repeat_count - 1) {
      console.log('🔕 Maximum alarm repeats reached');
      this.isAlarmActive = false;
      return;
    }

    console.log(`⏰ Scheduling alarm repeat in ${repeat_after} seconds...`);

    this.alarmInterval = setTimeout(() => {
      alarmConfig.current_repeats = currentRepeats + 1;
      alarmData.data = alarmConfig;
      
      console.log(`🔄 Repeating alarm (${currentRepeats + 1}/${repeat_count})`);
      this.isAlarmActive = false; // Reset flag for repeat
      this.showAlarmNotification(alarmData);
    }, repeat_after * 1000);
  }

  snoozeAlarm(alarmData, alarmConfig) {
    this.stopAlarm(alarmData.id);
    
    // Snooze for 5 minutes
    console.log('😴 Snoozing alarm for 5 minutes...');
    this.alarmInterval = setTimeout(() => {
      this.isAlarmActive = false;
      this.showAlarmNotification(alarmData);
    }, 5 * 60 * 1000); // 5 minutes
  }

  async markNotificationAsRead(notificationId, userId) {
    try {
      console.log(`✅ Marking notification ${notificationId} as read for user ${userId}...`);
      
      const { data, error } = await supabase
        .from('notifications')
        .update({ 
          is_read: true,
          updated_at: new Date().toISOString()
        })
        .eq('id', notificationId)
        .eq('user_id', userId);

      if (error) {
        console.error('❌ Supabase error marking as read:', error);
      } else {
        console.log('✅ Notification marked as read in Supabase');
        console.log('📊 Update response:', data);
        
        // Verify the update by checking the record
        const { data: verifyData, error: verifyError } = await supabase
          .from('notifications')
          .select('id, is_read, updated_at')
          .eq('id', notificationId)
          .single();
          
        if (verifyError) {
          console.error('❌ Failed to verify update:', verifyError);
        } else {
          console.log('🔍 Verification - notification status:', verifyData);
        }
      }
    } catch (error) {
      console.error('❌ Failed to mark notification as read:', error);
    }
  }

  async startAlarmPolling(userId) {
    console.log('🔄 Starting alarm polling for user:', userId);
    this.currentUserId = userId;
    
    // Check for alarms immediately
    await this.checkForAlarms(userId);
    
    // Set up polling every 30 seconds
    this.pollingInterval = setInterval(async () => {
      console.log('🔍 Polling for alarms...');
      await this.checkForAlarms(userId);
    }, 30000); // 30 seconds
  }

  stopAlarmPolling() {
    if (this.pollingInterval) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
      console.log('🔇 Stopped alarm polling');
    }
  }

  // Clean up resources
  async cleanup() {
    await this.stopAlarmSound();
    this.stopAlarmPolling();
    
    if (this.alarmInterval) {
      clearTimeout(this.alarmInterval);
    }
    
    if (this.sound) {
      await this.sound.unloadAsync();
      this.sound = null;
    }

    // Remove notification listeners
    if (this.notificationListener) {
      Notifications.removeNotificationSubscription(this.notificationListener);
    }
    
    if (this.responseListener) {
      Notifications.removeNotificationSubscription(this.responseListener);
    }

    // Remove app state listener
    if (this.appStateListener) {
      this.appStateListener.remove();
    }

    this.currentUserId = null;
  }
}

export default new NotificationService();
