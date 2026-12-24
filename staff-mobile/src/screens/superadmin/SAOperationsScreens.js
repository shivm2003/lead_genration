import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, Switch, Alert, StyleSheet } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { SectionCard, LoadingState, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi, API_BASE_URL } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

export function SAMoreMenuScreen({ navigation }) {
  const { user, logout } = useStaffAuth();
  const items = [
    { key: 'SAAdmins', icon: 'people', title: 'Admin Management', sub: 'Create, edit, reset password & deactivate' },
    { key: 'SAExcelImport', icon: 'cloud-upload', title: 'Excel / CSV Import', sub: 'Upload, map columns, dedup & history' },
    { key: 'SACallAudit', icon: 'call', title: 'Call Audit Logs', sub: 'Internal server UTC/IST timestamps & CSV' },
    { key: 'SAWhatsAppTemplates', icon: 'logo-whatsapp', title: 'WhatsApp Templates', sub: 'Variables, categories & version history' },
    { key: 'SAAnalytics', icon: 'bar-chart', title: 'Performance Analytics', sub: 'Employee comparison & Excel export' },
    { key: 'SAFollowUps', icon: 'alarm', title: 'Follow-Up Monitoring', sub: 'Today, overdue & cross-admin queue' },
    { key: 'SAReassign', icon: 'swap-horizontal', title: 'Reassign Leads', sub: 'Move leads between admins with reason & audit' },
    { key: 'SAAutoAssignSettings', icon: 'options', title: 'Auto-Assignment Rules', sub: 'Algorithm, capacity & heartbeat thresholds' },
    { key: 'SAAuditLogs', icon: 'shield-checkmark', title: 'System Audit Logs', sub: 'Immutable admin & Super Admin actions' },
    { key: 'SASettings', icon: 'settings', title: 'System Settings', sub: 'Tracking, intervals & permissions' },
  ];

  return (
    <ScreenShell hasTabBar>
      <BrandHeader />
      <Text style={styles.title}>Super Admin Tools</Text>
      <Text style={styles.sub}>{user?.fullName} • {user?.employeeId || 'SA-001'}</Text>

      <View style={{ marginTop: 10, gap: 7 }}>
        {items.map((it) => (
          <TouchableOpacity key={it.key} style={styles.menuRow} onPress={() => navigation.navigate(it.key)}>
            <View style={styles.iconBox}><Ionicons name={it.icon} size={20} color={colors.bluePrimary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.menuTitle}>{it.title}</Text>
              <Text style={styles.sub}>{it.sub}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.navy} />
          </TouchableOpacity>
        ))}

        <TouchableOpacity style={styles.logoutRow} onPress={logout}>
          <Ionicons name="log-out-outline" size={20} color={colors.danger} />
          <Text style={{ fontSize: 14, fontWeight: '800', color: colors.danger, flex: 1 }}>Logout</Text>
        </TouchableOpacity>
      </View>
    </ScreenShell>
  );
}

export function SAAutoAssignSettingsScreen({ navigation }) {
  const { token } = useStaffAuth();
  const [algo, setAlgo] = useState('workload');
  const [maxLeads, setMaxLeads] = useState('500');
  const [enabled, setEnabled] = useState(false);
  const [hb, setHb] = useState('30');
  const [thresh, setThresh] = useState('90');

  useEffect(() => {
    staffApi.getAssignmentSettings(token).then((r) => {
      const s = r.settings || {};
      setAlgo(s.algorithm || 'workload');
      setMaxLeads(String(s.maximum_leads_per_admin || 500));
      setEnabled(Boolean(s.auto_assignment_enabled));
      setHb(String(s.heartbeat_interval_sec || 30));
      setThresh(String(s.inactive_threshold_sec || 90));
    }).catch(() => {});
  }, [token]);

  const save = async () => {
    try {
      await staffApi.updateAssignmentSettings(token, {
        algorithm: algo,
        maximumLeadsPerAdmin: Number(maxLeads) || 500,
        autoAssignmentEnabled: enabled,
        heartbeatIntervalSec: Number(hb) || 30,
        inactiveThresholdSec: Number(thresh) || 90,
      });
      Alert.alert('Saved', 'Assignment & monitoring settings updated.');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />
      <Text style={styles.title}>Auto-Assignment Settings</Text>
      <SectionCard>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={styles.menuTitle}>Enable Auto-Assignment</Text>
          <Switch value={enabled} onValueChange={setEnabled} trackColor={{ false: '#CBD5E1', true: colors.bluePrimary }} />
        </View>
        <Text style={staffStyles.label}>Algorithm</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {['round_robin', 'equal', 'workload', 'capacity'].map((a) => (
            <TouchableOpacity key={a} style={[staffStyles.chip, algo === a && staffStyles.chipActive]} onPress={() => setAlgo(a)}>
              <Text style={[staffStyles.chipText, algo === a && staffStyles.chipTextActive]}>{a}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={staffStyles.label}>Max Leads per Admin</Text>
        <TextInput style={staffStyles.input} keyboardType="number-pad" value={maxLeads} onChangeText={setMaxLeads} />
        <Text style={staffStyles.label}>Heartbeat Interval (seconds)</Text>
        <TextInput style={staffStyles.input} keyboardType="number-pad" value={hb} onChangeText={setHb} />
        <Text style={staffStyles.label}>Inactive Threshold (seconds)</Text>
        <TextInput style={staffStyles.input} keyboardType="number-pad" value={thresh} onChangeText={setThresh} />
        <GradientButton title="Save Settings" onPress={save} height={46} style={{ marginTop: 14 }} />
      </SectionCard>
    </ScreenShell>
  );
}

export function SAAnalyticsScreen({ navigation }) {
  const { token } = useStaffAuth();
  const [data, setData] = useState(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    staffApi.getSuperAdminAnalytics(token, { range: '30d' }).then(setData).catch(() => {});
  }, [token]);

  const exportExcel = async () => {
    setExporting(true);
    try {
      const path = `${FileSystem.cacheDirectory}staff-report-${Date.now()}.xlsx`;
      const dl = await FileSystem.downloadAsync(`${API_BASE_URL}/api/staff/superadmin/reports/export.xlsx`, path, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(dl.uri);
      else Alert.alert('Downloaded', dl.uri);
    } catch (err) {
      Alert.alert('Export Error', err.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />
      <Text style={styles.title}>Performance Analytics</Text>
      <Text style={staffStyles.disclaimer}>ℹ️ Call initiation counts do NOT equal connected calls or completed conversations.</Text>
      <GradientButton title={exporting ? 'Exporting…' : 'Export Excel Report (.xlsx)'} onPress={exportExcel} disabled={exporting} height={44} />

      <SectionCard title="Admin Comparison (Last 30 Days)">
        {(data?.adminComparison || []).map((a) => (
          <View key={a.id} style={styles.compRow}>
            <Text style={styles.menuTitle}>{a.full_name} ({a.employee_id || '—'})</Text>
            <Text style={styles.sub}>
              Assigned: {a.assigned} · Calls Init: {a.calls_initiated} · Int: {a.interested} · Conv: {a.converted} ({a.conversionRate}%)
            </Text>
          </View>
        ))}
      </SectionCard>
    </ScreenShell>
  );
}

export function SAFollowUpsScreen({ navigation }) {
  const { token } = useStaffAuth();
  const [bucket, setBucket] = useState('today');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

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

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />
      <Text style={styles.title}>Follow-Up Monitoring</Text>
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
        <Text style={[styles.sub, { textAlign: 'center', padding: 24 }]}>No {bucket} follow-ups.</Text>
      ) : rows.map((f) => (
        <View key={f.id} style={staffStyles.listCard}>
          <Text style={styles.menuTitle}>{f.customer_name} (+91 {f.phone})</Text>
          <Text style={styles.sub}>Admin: {f.admin_name} · {f.scheduled_date} {f.scheduled_time} IST</Text>
          {f.notes ? <Text style={styles.sub}>{f.notes}</Text> : null}
          {bucket === 'overdue' && (
            <TouchableOpacity
              style={[staffStyles.actionBtn, { backgroundColor: colors.blueTint, marginTop: 8 }]}
              onPress={() => navigation.navigate('SAReassign', { preselectLeadId: f.lead_id })}
            >
              <Text style={[staffStyles.actionTxt, { color: colors.bluePrimary }]}>Reassign Overdue Lead</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}
    </ScreenShell>
  );
}

export function SAAuditLogsScreen({ navigation }) {
  const { token } = useStaffAuth();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    staffApi.getAuditLogs(token).then((r) => setLogs(r.logs || [])).finally(() => setLoading(false));
  }, [token]);

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />
      <Text style={styles.title}>System Audit Logs</Text>
      <Text style={styles.sub}>Immutable log protected against Admin edits or deletion</Text>
      {loading ? <LoadingState /> : logs.map((l) => (
        <View key={l.id} style={[staffStyles.listCard, { marginTop: 6 }]}>
          <Text style={styles.menuTitle}>{l.action} ({l.entity_type} #{l.entity_id || '—'})</Text>
          <Text style={styles.sub}>{l.actor_name || 'System'} ({l.actor_role || '—'}) · {formatIST(l.created_at)}</Text>
        </View>
      ))}
    </ScreenShell>
  );
}

export function SASettingsScreen({ navigation }) {
  const { user, logout } = useStaffAuth();
  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />
      <Text style={styles.title}>System Settings</Text>
      <SectionCard title="Account">
        <Text style={styles.menuTitle}>{user?.fullName}</Text>
        <Text style={styles.sub}>{user?.email} · +91 {user?.phone} · Role: {user?.staffRole}</Text>
      </SectionCard>
      <SectionCard title="Configuration Shortcuts">
        <TouchableOpacity style={styles.menuRow} onPress={() => navigation.navigate('SAAutoAssignSettings')}>
          <Text style={[styles.menuTitle, { flex: 1 }]}>Assignment &amp; Heartbeat Thresholds</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.navy} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.logoutRow} onPress={logout}>
          <Ionicons name="log-out-outline" size={20} color={colors.danger} />
          <Text style={{ fontSize: 14, fontWeight: '800', color: colors.danger, flex: 1 }}>Sign Out</Text>
        </TouchableOpacity>
      </SectionCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  sub: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: radii.md, padding: 12, borderWidth: 1, borderColor: colors.borderLight },
  iconBox: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.blueTint, alignItems: 'center', justifyContent: 'center' },
  menuTitle: { fontSize: 13.5, fontWeight: '800', color: colors.navy },
  logoutRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.dangerTint, borderRadius: radii.md, padding: 13, borderWidth: 1, borderColor: colors.dangerBorder, marginTop: 8 },
  compRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
});

