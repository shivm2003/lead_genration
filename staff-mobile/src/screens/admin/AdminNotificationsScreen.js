import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import { useToast } from '../../components/ToastProvider';
import { LoadingState, EmptyState, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

export default function AdminNotificationsScreen({ navigation }) {
  const { token } = useStaffAuth();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffApi.getNotifications(token);
      setItems(res.notifications || []);
      setUnreadCount(Number(res.unreadCount || 0));
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const markAllRead = async () => {
    try {
      await staffApi.markNotificationsRead(token);
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
      toast.show('All notifications marked read', 'success');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const openNotification = async (n) => {
    if (!n.is_read) {
      staffApi.markNotificationRead(token, n.id).catch(() => {});
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    const leadId = Number.parseInt(n.entity_id, 10);
    if (Number.isFinite(leadId) && leadId > 0) {
      navigation.navigate('AdminLeadDetails', { leadId });
    }
  };

  return (
    <ScreenShell>
      <BrandHeader
        showBack
        onBack={() => navigation.goBack()}
        rightSlot={
          unreadCount > 0 ? (
            <TouchableOpacity style={styles.readAllBtn} onPress={markAllRead}>
              <Text style={styles.readAllTxt}>Mark All Read</Text>
            </TouchableOpacity>
          ) : null
        }
      />

      <Text style={styles.title}>Notifications ({unreadCount} unread)</Text>
      <Text style={styles.sub}>Lead assignments, reassignments & follow-up alerts</Text>

      {loading && items.length === 0 ? (
        <LoadingState text="Loading notifications…" />
      ) : items.length === 0 ? (
        <EmptyState icon="notifications-off-outline" title="No notifications yet" subtitle="Assignments and reminders will appear here." />
      ) : (
        items.map((n) => (
          <TouchableOpacity
            key={n.id}
            style={[staffStyles.listCard, !n.is_read && styles.unreadCard]}
            onPress={() => openNotification(n)}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                {!n.is_read && <View style={styles.dot} />}
                <Text style={styles.itemTitle}>{n.title}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </View>
            <Text style={styles.body}>{n.body}</Text>
            <Text style={styles.time}>{formatIST(n.created_at)}</Text>
          </TouchableOpacity>
        ))
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  readAllBtn: { backgroundColor: colors.blueTint, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.sm },
  readAllTxt: { fontSize: 11.5, fontWeight: '800', color: colors.bluePrimary },
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 2, marginBottom: 10 },
  unreadCard: { borderColor: colors.bluePrimary, backgroundColor: '#F0F7FF' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.bluePrimary },
  itemTitle: { fontSize: 14, fontWeight: '800', color: colors.navy, flex: 1 },
  body: { fontSize: 12.5, color: colors.textSecondary, marginTop: 4 },
  time: { fontSize: 10.5, color: colors.textMuted, marginTop: 4 },
});

