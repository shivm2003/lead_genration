import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, Modal, ScrollView, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import { ActivityDot, LoadingState, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

export default function SAActivityMonitorScreen() {
  const { token } = useStaffAuth();
  const [admins, setAdmins] = useState([]);
  const [threshold, setThreshold] = useState(90);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [logs, setLogs] = useState([]);

  const load = useCallback(async () => {
    try {
      const res = await staffApi.getActivityMonitor(token);
      setAdmins(res.admins || []);
      setThreshold(res.inactiveThresholdSec || 90);
    } catch (err) {
      Alert.alert('Monitor Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const openLogs = async (a) => {
    setSelected(a);
    setLogs([]);
    try {
      const res = await staffApi.getAdminActivityLogs(token, a.id);
      setLogs(res.logs || []);
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const revoke = (a) => {
    if (!a.sessionId) return;
    Alert.alert('Revoke Session', `Sign out ${a.fullName} immediately?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Revoke',
        style: 'destructive',
        onPress: async () => {
          try {
            await staffApi.revokeSession(token, a.sessionId);
            load();
          } catch (err) {
            Alert.alert('Error', err.message);
          }
        },
      },
    ]);
  };

  return (
    <ScreenShell hasTabBar>
      <BrandHeader
        rightSlot={
          <TouchableOpacity style={styles.refBtn} onPress={load}>
            <Ionicons name="refresh" size={18} color={colors.bluePrimary} />
          </TouchableOpacity>
        }
      />

      <Text style={styles.title}>Live Activity Monitor</Text>
      <Text style={styles.sub}>
        Auto-refreshes every 15s • Marked inactive after {threshold}s without foreground heartbeat
      </Text>

      {loading && admins.length === 0 ? (
        <LoadingState />
      ) : (
        <View style={{ marginTop: 10 }}>
          {admins.map((a) => (
            <View key={a.id} style={staffStyles.listCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{a.fullName} {a.employeeId ? `(${a.employeeId})` : ''}</Text>
                  <Text style={styles.meta}>Current Screen: <Text style={{ fontWeight: '800', color: colors.navy }}>{a.currentScreen || '—'}</Text></Text>
                </View>
                <ActivityDot status={a.status} />
              </View>

              <View style={styles.metaGrid}>
                <Text style={styles.meta}>Login: {formatIST(a.lastLoginAt)}</Text>
                <Text style={styles.meta}>Logout: {formatIST(a.lastLogoutAt)}</Text>
                <Text style={styles.meta}>Last Heartbeat: {formatIST(a.lastHeartbeatAt)}</Text>
                <Text style={styles.meta}>Last Active: {formatIST(a.lastActiveAt)}</Text>
                <Text style={styles.meta}>Calls Today: {a.callsToday} · WA Today: {a.waSharesToday ?? 0} · Leads Updated: {a.leadsUpdatedToday}</Text>
                <Text style={styles.meta}>Assigned: {a.assignedLeads} · Calling Queue Left: {a.queueRemaining ?? 0}</Text>
              </View>

              <View style={[staffStyles.row, { marginTop: 10 }]}>
                <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: colors.blueTint }]} onPress={() => openLogs(a)}>
                  <Ionicons name="time" size={13} color={colors.bluePrimary} />
                  <Text style={[staffStyles.actionTxt, { color: colors.bluePrimary }]}>Activity Log</Text>
                </TouchableOpacity>
                {a.sessionStatus === 'active' && a.staffRole !== 'SUPER_ADMIN' && (
                  <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#FEE2E2' }]} onPress={() => revoke(a)}>
                    <Ionicons name="log-out" size={13} color="#B91C1C" />
                    <Text style={[staffStyles.actionTxt, { color: '#B91C1C' }]}>Revoke Session</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}
        </View>
      )}

      <Modal visible={Boolean(selected)} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <View style={staffStyles.modalBg}>
          <View style={staffStyles.modalSheet}>
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>{selected?.fullName} — Events</Text>
              <TouchableOpacity onPress={() => setSelected(null)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 420 }}>
              {logs.length === 0 ? (
                <Text style={styles.meta}>No activity events recorded yet.</Text>
              ) : logs.map((l) => (
                <View key={l.id} style={styles.logRow}>
                  <Text style={styles.logType}>{l.event_type} · {l.screen_name || '—'}</Text>
                  <Text style={styles.meta}>{formatIST(l.event_timestamp)}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  refBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderLight },
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  sub: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
  name: { fontSize: 15, fontWeight: '800', color: colors.navy },
  metaGrid: { marginTop: 6, gap: 2 },
  meta: { fontSize: 11.5, color: colors.textSecondary },
  logRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  logType: { fontSize: 12.5, fontWeight: '800', color: colors.navy },
});

