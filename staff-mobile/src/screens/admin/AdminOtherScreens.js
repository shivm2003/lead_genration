import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, Modal, Alert, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { SectionCard, SimpleBarChart, LoadingState, EmptyState, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

export function AdminFollowUpsScreen({ navigation }) {
  const { token } = useStaffAuth();
  const [bucket, setBucket] = useState('today');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [resched, setResched] = useState(null);
  const [rDate, setRDate] = useState('');
  const [rTime, setRTime] = useState('11:00');
  const [rNotes, setRNotes] = useState('');

  const openResched = (f) => {
    setResched(f);
    setRDate(f.scheduled_date || '');
    setRTime(f.scheduled_time || '11:00');
    setRNotes(f.notes || '');
  };

  const saveResched = async () => {
    if (!resched || !/^\d{4}-\d{2}-\d{2}$/.test(rDate.trim())) {
      Alert.alert('Date Format', 'Use YYYY-MM-DD (e.g. 2026-12-26).');
      return;
    }
    try {
      await staffApi.updateFollowUp(token, resched.id, {
        scheduledDate: rDate.trim(),
        scheduledTime: rTime.trim() || '11:00',
        notes: rNotes.trim(),
      });
      setResched(null);
      load();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffApi.getFollowUps(token, { bucket });
      setRows(res.followUps || []);
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token, bucket]);

  useEffect(() => { load(); }, [load]);

  const markDone = async (id) => {
    await staffApi.completeFollowUp(token, id).catch((e) => Alert.alert('Error', e.message));
    load();
  };

  return (
    <ScreenShell hasTabBar>
      <BrandHeader />
      <Text style={styles.title}>My Follow-Ups</Text>
      <View style={staffStyles.chipBar}>
        <View style={staffStyles.row}>
          {['today', 'overdue', 'upcoming', 'completed'].map((b) => (
            <TouchableOpacity key={b} style={[staffStyles.chip, bucket === b && staffStyles.chipActive]} onPress={() => setBucket(b)}>
              <Text style={[staffStyles.chipText, bucket === b && staffStyles.chipTextActive]}>{b.toUpperCase()}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      {loading ? <LoadingState /> : rows.length === 0 ? (
        <EmptyState icon="calendar-outline" title={`No ${bucket} follow-ups`} />
      ) : rows.map((f) => (
        <View key={f.id} style={staffStyles.listCard}>
          <Text style={styles.name}>{f.customer_name} (+91 {f.phone})</Text>
          <Text style={styles.sub}>{f.scheduled_date} {f.scheduled_time} IST · {f.loan_type}</Text>
          {f.notes ? <Text style={styles.sub}>{f.notes}</Text> : null}
          <View style={[staffStyles.row, { marginTop: 8 }]}>
            <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: colors.blueTint }]} onPress={() => navigation.navigate('AdminLeadDetails', { leadId: f.lead_id })}>
              <Text style={[staffStyles.actionTxt, { color: colors.bluePrimary }]}>Open Lead</Text>
            </TouchableOpacity>
            {f.followup_status === 'pending' && (
              <>
                <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#EEF2FF' }]} onPress={() => openResched(f)}>
                  <Text style={[staffStyles.actionTxt, { color: '#4338CA' }]}>Reschedule</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#DCFCE7' }]} onPress={() => markDone(f.id)}>
                  <Text style={[staffStyles.actionTxt, { color: '#166534' }]}>Complete</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      ))}

      <Modal visible={Boolean(resched)} transparent animationType="fade" onRequestClose={() => setResched(null)}>
        <View style={staffStyles.modalBg}>
          <View style={staffStyles.modalSheet}>
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>Reschedule Follow-Up</Text>
              <TouchableOpacity onPress={() => setResched(null)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <Text style={styles.sub}>{resched?.customer_name}</Text>
            <Text style={staffStyles.label}>Date (YYYY-MM-DD)</Text>
            <TextInput style={staffStyles.input} value={rDate} onChangeText={setRDate} placeholder="2026-12-27" />
            <Text style={staffStyles.label}>Time (HH:mm IST)</Text>
            <TextInput style={staffStyles.input} value={rTime} onChangeText={setRTime} placeholder="11:30" />
            <Text style={staffStyles.label}>Notes</Text>
            <TextInput style={staffStyles.input} value={rNotes} onChangeText={setRNotes} placeholder="Callback notes…" />
            <GradientButton title="Save Reschedule" onPress={saveResched} height={44} style={{ marginTop: 12 }} />
          </View>
        </View>
      </Modal>
    </ScreenShell>
  );
}

export function AdminPerformanceScreen() {
  const { token } = useStaffAuth();
  const [stats, setStats] = useState(null);

  const loadPerf = useCallback(() => {
    staffApi.getAdminAnalytics(token).then((r) => setStats(r.stats || {})).catch(() => {});
  }, [token]);

  useEffect(() => { loadPerf(); }, [loadPerf]);
  useFocusEffect(useCallback(() => { loadPerf(); }, [loadPerf]));

  const s = stats || {};
  const target = s.dailyCallTarget || 50;
  const todayCalls = s.callsInitiatedToday || 0;
  const targetPct = Math.min(100, Math.round((todayCalls / Math.max(1, target)) * 100));
  const funnel = s.funnel || { assigned: s.totalAssigned || 0, called: 0, interested: s.interestedLeads || 0, converted: s.convertedLeads || 0 };
  const bars = [
    { label: 'Assign', value: s.totalAssigned || 0, color: colors.navy },
    { label: 'Calls', value: s.totalCallsInitiated || 0, color: '#6D28D9' },
    { label: 'Int.', value: s.interestedLeads || 0, color: '#0E7490' },
    { label: 'Conv.', value: s.convertedLeads || 0, color: '#16A34A' },
  ];

  return (
    <ScreenShell hasTabBar>
      <BrandHeader />
      <Text style={styles.title}>My Performance</Text>
      <Text style={staffStyles.disclaimer}>Personal metrics only. Call initiation counts reflect dialler launches only.</Text>

      <SectionCard
        title={`Daily Call Goal: ${todayCalls} / ${target} (${targetPct}%)`}
        subtitle={`Active calling days (last 14d): ${s.activeDays14d || 0} day(s)`}
      >
        <View style={styles.progTrack}>
          <View style={[styles.progFill, { width: `${targetPct}%` }]} />
        </View>
      </SectionCard>

      <SectionCard title="Personal Conversion Funnel">
        {[
          { label: 'Assigned Leads', val: funnel.assigned, color: colors.navy },
          { label: 'Leads Called', val: funnel.called, color: '#6D28D9' },
          { label: 'Interested', val: funnel.interested, color: '#0E7490' },
          { label: 'Converted', val: funnel.converted, color: '#16A34A' },
        ].map((step) => {
          const pct = funnel.assigned > 0 ? Math.round((step.val / funnel.assigned) * 100) : 0;
          return (
            <View key={step.label} style={{ marginTop: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={styles.sub}>{step.label}</Text>
                <Text style={[styles.sub, { fontWeight: '800', color: colors.navy }]}>{step.val} ({pct}%)</Text>
              </View>
              <View style={styles.progTrack}>
                <View style={[styles.progFill, { width: `${Math.min(100, pct)}%`, backgroundColor: step.color }]} />
              </View>
            </View>
          );
        })}
      </SectionCard>

      <SectionCard title={`Conversion Rate: ${s.conversionRate || 0}%`}>
        <SimpleBarChart data={bars} />
      </SectionCard>
      <SectionCard title="Breakdown">
        <Text style={styles.line}>Total Assigned: {s.totalAssigned || 0}</Text>
        <Text style={styles.line}>Calls Initiated Today: {s.callsInitiatedToday || 0}</Text>
        <Text style={styles.line}>Follow-ups Completed: {s.followUpsCompleted || 0}</Text>
        <Text style={styles.line}>Follow-ups Pending: {s.followUpsPending || 0}</Text>
        <Text style={styles.line}>Interested Leads: {s.interestedLeads || 0}</Text>
        <Text style={styles.line}>Converted Leads: {s.convertedLeads || 0}</Text>
      </SectionCard>
    </ScreenShell>
  );
}

export function AdminCallHistoryScreen({ navigation }) {
  const { token } = useStaffAuth();
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    staffApi.getMyCallHistory(token).then((r) => setCalls(r.calls || [])).finally(() => setLoading(false));
  }, [token]);

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />
      <Text style={styles.title}>My Call History</Text>
      <Text style={styles.sub}>Personal call outcomes (internal audit timestamps restricted to Super Admin)</Text>
      {loading ? <LoadingState /> : calls.length === 0 ? (
        <EmptyState icon="call-outline" title="No calls yet" />
      ) : calls.map((c) => (
        <View key={c.id} style={[staffStyles.listCard, { marginTop: 6 }]}>
          <Text style={styles.name}>{c.customerName} (+91 {c.mobileNumber})</Text>
          <Text style={styles.sub}>Status: {c.callOutcome ? c.callOutcome.replace(/_/g, ' ') : c.statusLabel}</Text>
          {c.outcomeNotes ? <Text style={styles.sub}>{c.outcomeNotes}</Text> : null}
        </View>
      ))}
    </ScreenShell>
  );
}

export function AdminProfileScreen() {
  const { token, user, logout, refreshProfile } = useStaffAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [currPwd, setCurrPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');

  const saveProfile = async () => {
    try {
      await staffApi.updateProfile(token, { fullName, email });
      await refreshProfile();
      Alert.alert('Saved', 'Profile updated.');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const changePwd = async () => {
    try {
      await staffApi.changePassword(token, { currentPassword: currPwd, newPassword: newPwd });
      setCurrPwd(''); setNewPwd('');
      Alert.alert('Done', 'Password changed.');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  return (
    <ScreenShell hasTabBar>
      <BrandHeader />
      <Text style={styles.title}>My Profile</Text>
      <SectionCard title={user?.fullName || 'Admin'} subtitle={`${user?.employeeId || 'ADMIN'} • +91 ${user?.phone}`}>
        <Text style={styles.sub}>Last Login: {formatIST(user?.lastLoginAt)}</Text>
        <Text style={staffStyles.label}>Full Name</Text>
        <TextInput style={staffStyles.input} value={fullName} onChangeText={setFullName} />
        <Text style={staffStyles.label}>Email</Text>
        <TextInput style={staffStyles.input} value={email} onChangeText={setEmail} autoCapitalize="none" />
        <GradientButton title="Save Profile" onPress={saveProfile} height={44} style={{ marginTop: 10 }} />
      </SectionCard>

      <SectionCard title="Change Password">
        <TextInput style={staffStyles.input} value={currPwd} onChangeText={setCurrPwd} secureTextEntry placeholder="Current password" />
        <TextInput style={[staffStyles.input, { marginTop: 8 }]} value={newPwd} onChangeText={setNewPwd} secureTextEntry placeholder="New password (8+ chars)" />
        <GradientButton title="Update Password" onPress={changePwd} height={44} style={{ marginTop: 10 }} />
      </SectionCard>

      {user?.canSwitchRole && (
        <SectionCard title="Super Admin Access" subtitle="Your fixed role is Super Admin">
          <GradientButton
            title="Switch to Super Admin View"
            height={44}
            onPress={() => {
              Alert.alert(
                'Switch to Super Admin View',
                'You will be signed out and must login again to load Super Admin screens.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Switch & Logout',
                    onPress: async () => {
                      try {
                        await staffApi.switchMyRole(token, 'SUPER_ADMIN');
                        await logout();
                      } catch (err) {
                        Alert.alert('Error', err.message);
                      }
                    },
                  },
                ]
              );
            }}
          />
        </SectionCard>
      )}

      <TouchableOpacity style={styles.logoutRow} onPress={logout}>
        <Ionicons name="log-out-outline" size={20} color={colors.danger} />
        <Text style={{ fontSize: 14, fontWeight: '800', color: colors.danger, flex: 1 }}>Logout</Text>
      </TouchableOpacity>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  name: { fontSize: 14.5, fontWeight: '800', color: colors.navy },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  line: { fontSize: 13, fontWeight: '700', color: colors.navy, paddingVertical: 4 },
  progTrack: { height: 8, backgroundColor: '#E2E8F0', borderRadius: 999, overflow: 'hidden', marginTop: 6 },
  progFill: { height: '100%', backgroundColor: colors.bluePrimary, borderRadius: 999 },
  logoutRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.dangerTint, borderRadius: radii.md, padding: 13, borderWidth: 1, borderColor: colors.dangerBorder, marginTop: 14 },
});

