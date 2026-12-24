import { Platform } from 'react-native';

let Notifications = null;
try {
  // Dynamically require so environments without native notification module fail gracefully
  Notifications = require('expo-notifications');
} catch {
  Notifications = null;
}

if (Notifications && typeof Notifications.setNotificationHandler === 'function') {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // ignore in unsupported runtimes
  }
}

export async function scheduleCallingFollowUpNotification({ callingId, fullName, phone, loanType, triggerDate }) {
  if (!Notifications || Platform.OS === 'web') return { scheduled: false, reason: 'unsupported' };
  const dateObj = triggerDate instanceof Date ? triggerDate : new Date(triggerDate);
  if (Number.isNaN(dateObj.getTime()) || dateObj.getTime() <= Date.now() + 5000) {
    return { scheduled: false, reason: 'past_time' };
  }

  try {
    const perm = await Notifications.getPermissionsAsync();
    let status = perm?.status;
    if (status !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      status = req?.status;
    }
    if (status !== 'granted') {
      return { scheduled: false, reason: 'denied' };
    }

    if (Platform.OS === 'android' && typeof Notifications.setNotificationChannelAsync === 'function') {
      await Notifications.setNotificationChannelAsync('calling-followups', {
        name: 'Calling Follow-Ups',
        importance: Notifications.AndroidImportance?.HIGH ?? 4,
        sound: 'default',
      });
    }

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: `📞 Follow-Up: ${fullName || 'Customer'}`,
        body: `${phone || ''}${loanType ? ` · ${loanType}` : ''} — Tap to call & update remark`,
        data: { callingId },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes?.DATE ?? 'date',
        date: dateObj,
        channelId: Platform.OS === 'android' ? 'calling-followups' : undefined,
      },
    });
    return { scheduled: true, notificationId: id };
  } catch (err) {
    return { scheduled: false, reason: err?.message || 'error' };
  }
}

