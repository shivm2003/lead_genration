import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import CreateLeadModal from '../../components/CreateLeadModal';
import { KpiCard, SectionCard, LoadingState, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

export default function AdminDashboardScreen({ navigation }) {
  const { token, user } = useStaffAuth();
  const [stats, setStats] = useState(null);
  const [followUps, setFollowUps] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const [an, fu, nt] = await Promise.all([
        staffApi.getAdminAnalytics(token),
        staffApi.getFollowUps(token, { bucket: 'today' }),
        staffApi.getNotifications(token),
      ]);
      setStats(an.stats || {});
      setFollowUps(fu.followUps || []);
      setNotifications(nt.notifications || []);
      setUnreadCount(Number(nt.unreadCount || 0));
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const s = stats || {};

  return (
    <ScreenShell hasTabBar>
      <BrandHeader
        rightSlot={
          <View style={staffStyles.row}>
            <TouchableOpacity style={styles.refBtn} onPress={() => navigation.navigate('AdminNotifications')}>
              <Ionicons name="notifications-outline" size={18} color={colors.bluePrimary} />
              {unreadCount > 0 && (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeTxt}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.refBtn} onPress={load}>
              <Ionicons name="refresh" size={18} color={colors.bluePrimary} />
            </TouchableOpacity>
          </View>
        }
      />

      <View style={styles.hero}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>EMPLOYEE CALLING PORTAL</Text>
          <Text style={styles.title}>{user?.fullName || 'Admin'}</Text>
          <Text style={styles.sub}>{user?.employeeId || 'ADMIN'} • Ready to call assigned leads</Text>
        </View>
        <View style={styles.roleBadge}><Text style={styles.roleTxt}>ADMIN</Text></View>
      </View>

      {loading && !stats ? (
        <LoadingState />
      ) : (
        <>
          <View style={[staffStyles.grid2, { marginTop: 10 }]}>
            <KpiCard label="Total Assigned" value={s.totalAssigned} icon="people" accent={colors.navy} onPress={() => navigation.navigate('AdminLeadsTab')} />
            <KpiCard label="New Leads" value={s.newLeads} icon="sparkles" accent={colors.bluePrimary} />
            <KpiCard label="Pending Leads" value={s.pendingLeads} icon="hourglass" accent="#D97706" />
            <KpiCard label="Calls Initiated Today" value={s.callsInitiatedToday} icon="call" accent="#6D28D9" onPress={() => navigation.navigate('AdminCallHistory')} />
            <KpiCard label="Interested" value={s.interestedLeads} icon="thumbs-up" accent="#0E7490" />
            <KpiCard label="Follow-ups Due" value={s.followUpsPending} icon="alarm" accent="#EA580C" onPress={() => navigation.navigate('AdminFollowUpsTab')} />
            <KpiCard label="Converted Leads" value={s.convertedLeads} icon="trophy" accent="#16A34A" />
          </View>

          <View style={styles.quickRow}>
            <TouchableOpacity style={[styles.qBtn, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]} onPress={() => navigation.navigate('AdminCallQueue')}>
              <Ionicons name="flash" size={18} color={colors.bluePrimary} />
              <Text style={styles.qTxt}>Call Queue</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.qBtn} onPress={() => setCreateOpen(true)}>
              <Ionicons name="add-circle" size={18} color={colors.tealPrimary} />
              <Text style={styles.qTxt}>Add Lead</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.qBtn} onPress={() => navigation.navigate('AdminLoanTools')}>
              <Ionicons name="calculator" size={18} color="#0F766E" />
              <Text style={styles.qTxt}>EMI Tools</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.qBtn} onPress={() => navigation.navigate('AdminCallHistory')}>
              <Ionicons name="time" size={18} color="#6D28D9" />
              <Text style={styles.qTxt}>Calls</Text>
            </TouchableOpacity>
          </View>

          <SectionCard title="Today's Follow-Ups">
            {followUps.length === 0 ? (
              <Text style={styles.sub}>No pending follow-ups for today.</Text>
            ) : followUps.slice(0, 5).map((f) => (
              <TouchableOpacity key={f.id} style={styles.itemRow} onPress={() => navigation.navigate('AdminLeadDetails', { leadId: f.lead_id })}>
                <Text style={styles.itemTitle}>{f.customer_name} (+91 {f.phone})</Text>
                <Text style={styles.sub}>{f.scheduled_time} IST · {f.loan_type}</Text>
              </TouchableOpacity>
            ))}
          </SectionCard>

          {notifications.length > 0 && (
            <SectionCard title="Recent Notifications">
              {notifications.slice(0, 4).map((n) => (
                <View key={n.id} style={styles.itemRow}>
                  <Text style={styles.itemTitle}>{n.title}</Text>
                  <Text style={styles.sub}>{n.body}</Text>
                </View>
              ))}
            </SectionCard>
          )}
        </>
      )}

      <CreateLeadModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => load()}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  refBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderLight },
  bellBadge: { position: 'absolute', top: -3, right: -3, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  bellBadgeTxt: { color: '#FFFFFF', fontSize: 9, fontWeight: '900' },
  hero: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EAF3FF', borderRadius: radii.xl, padding: 14, borderWidth: 1, borderColor: colors.borderLight, marginTop: 4 },
  eyebrow: { fontSize: 10, fontWeight: '800', color: colors.tealPrimary, letterSpacing: 0.7 },
  title: { fontSize: 20, fontWeight: '900', color: colors.navy, marginTop: 1 },
  sub: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
  roleBadge: { backgroundColor: colors.bluePrimary, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radii.pill },
  roleTxt: { fontSize: 10, fontWeight: '800', color: colors.white },
  quickRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  qBtn: { flex: 1, backgroundColor: colors.white, borderRadius: radii.md, paddingVertical: 11, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.borderLight },
  qTxt: { fontSize: 11.5, fontWeight: '800', color: colors.navy },
  itemRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  itemTitle: { fontSize: 13.5, fontWeight: '800', color: colors.navy },
});

