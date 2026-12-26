import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import { AnimatedLoader } from '../../components/AnimatedLoader';
import { api } from '../../services/api';
import { useAuth } from '../../services/authContext';
import { colors } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

export default function CustomerNotificationsScreen({ navigation }) {
  const { token } = useAuth();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await api.getNotifications(token);
      setItems(res.notifications || []);
      setUnreadCount(Number(res.unreadCount || 0));
    } catch (err) {
      Alert.alert('Error', err.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const markAllRead = async () => {
    try {
      await api.markNotificationsRead(token);
      setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
      setUnreadCount(0);
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  return (
    <ScreenShell>
      <BrandHeader
        showBack
        onBack={() => navigation.goBack()}
        rightSlot={
          unreadCount > 0 ? (
            <TouchableOpacity style={styles.readBtn} onPress={markAllRead}>
              <Text style={styles.readTxt}>Mark All Read</Text>
            </TouchableOpacity>
          ) : null
        }
      />

      <Text style={styles.title}>Notifications</Text>
      <Text style={styles.sub}>{unreadCount} unread updates</Text>

      {loading && items.length === 0 ? (
        <AnimatedLoader text="Loading updates…" />
      ) : items.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="notifications-off-outline" size={34} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>No notifications yet</Text>
          <Text style={styles.emptySub}>Callback confirmations and application updates will appear here.</Text>
        </View>
      ) : (
        items.map((n) => (
          <TouchableOpacity
            key={n.id}
            style={[styles.card, !n.is_read && styles.unreadCard]}
            activeOpacity={0.8}
            onPress={() => {
              if (n.lead_id) navigation.navigate('EnquiryTracking', { leadId: n.lead_id });
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {!n.is_read && <View style={styles.dot} />}
              <Text style={styles.itemTitle}>{n.title}</Text>
              {n.lead_id ? <Ionicons name="chevron-forward" size={16} color={colors.textMuted} /> : null}
            </View>
            <Text style={styles.body}>{n.body}</Text>
            <Text style={styles.time}>{new Date(n.created_at).toLocaleString('en-IN')}</Text>
          </TouchableOpacity>
        ))
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  readBtn: { backgroundColor: '#EFF6FF', paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.sm, borderWidth: 1, borderColor: '#BFDBFE' },
  readTxt: { fontSize: 11.5, fontWeight: '800', color: colors.bluePrimary },
  title: { fontSize: 23, fontWeight: '800', color: colors.navy, marginTop: 6 },
  sub: { fontSize: 12.5, color: colors.textSecondary, marginTop: 2, marginBottom: 12 },
  card: { backgroundColor: colors.white, borderRadius: radii.md, padding: 13, borderWidth: 1, borderColor: colors.borderLight, marginBottom: 8, ...shadows.soft },
  unreadCard: { borderColor: colors.bluePrimary, backgroundColor: '#F0F7FF' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.bluePrimary },
  itemTitle: { fontSize: 14, fontWeight: '800', color: colors.navy, flex: 1 },
  body: { fontSize: 12.5, color: colors.textSecondary, marginTop: 4, lineHeight: 18 },
  time: { fontSize: 10.5, color: colors.textMuted, marginTop: 6 },
  emptyBox: { backgroundColor: colors.white, borderRadius: radii.lg, padding: 30, alignItems: 'center', borderWidth: 1, borderColor: colors.borderLight, marginTop: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: colors.navy, marginTop: 8 },
  emptySub: { fontSize: 12.5, color: colors.textSecondary, textAlign: 'center', marginTop: 4 },
});

