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
  const { token, user, logout } = useStaffAuth();
  const items = [
    { key: 'SAAdmins', icon: 'people', title: 'Admin Management', sub: 'Create, edit, reset password & deactivate' },
    { key: 'SAUsersDirectory', icon: 'people-circle', title: 'Users Directory', sub: 'View all Customers, Admins & Super Admins' },
    { key: 'SAExcelImport', icon: 'cloud-upload', title: 'Excel / CSV Import', sub: 'Upload, map columns, dedup & history' },
    { key: 'SACallAudit', icon: 'call', title: 'Call Audit Logs', sub: 'Internal server UTC/IST timestamps & CSV' },
    { key: 'SADocuments', icon: 'document-attach', title: 'Document Verification', sub: 'Verify KYC & income docs marked Received by Admins' },
    { key: 'SAWhatsAppActivity', icon: 'chatbubble-ellipses', title: 'WhatsApp Activity', sub: 'Track which lead received which template & by whom' },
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

        {user?.canSwitchRole && (
          <TouchableOpacity
            style={[styles.menuRow, { borderColor: '#FDE68A', backgroundColor: '#FFFBEB' }]}
            onPress={() => {
              Alert.alert(
                'Switch to Admin View',
                'You will be signed out and must login again to load the Admin interface & permissions.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Switch & Logout',
                    onPress: async () => {
                      try {
                        await staffApi.switchMyRole(token, 'ADMIN');
                        await logout();
                      } catch (err) {
                        Alert.alert('Error', err.message);
                      }
                    },
                  },
                ]
              );
            }}
          >
            <View style={[styles.iconBox, { backgroundColor: '#FEF3C7' }]}>
              <Ionicons name="swap-horizontal" size={20} color="#B45309" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.menuTitle}>Switch to Admin View</Text>
              <Text style={styles.sub}>Opens Admin interface after re-login</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#B45309" />
          </TouchableOpacity>
        )}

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
  const [admins, setAdmins] = useState([]);
  const [excludedIds, setExcludedIds] = useState([]);

  useEffect(() => {
    Promise.all([
      staffApi.getAssignmentSettings(token).catch(() => ({})),
      staffApi.getAdmins(token).catch(() => ({ admins: [] })),
    ]).then(([r, aRes]) => {
      const s = r.settings || {};
      setAlgo(s.algorithm || 'workload');
      setMaxLeads(String(s.maximum_leads_per_admin || 500));
      setEnabled(Boolean(s.auto_assignment_enabled));
      setHb(String(s.heartbeat_interval_sec || 30));
      setThresh(String(s.inactive_threshold_sec || 90));
      setExcludedIds(Array.isArray(s.excluded_admin_ids) ? s.excluded_admin_ids.map(Number) : []);
      setAdmins((aRes.admins || []).filter((a) => a.staffRole === 'ADMIN'));
    });
  }, [token]);

  const toggleExcluded = (id) => {
    setExcludedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const save = async () => {
    try {
      await staffApi.updateAssignmentSettings(token, {
        algorithm: algo,
        maximumLeadsPerAdmin: Number(maxLeads) || 500,
        autoAssignmentEnabled: enabled,
        excludedAdminIds: excludedIds,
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
        <Text style={staffStyles.label}>Eligible / Excluded Admins</Text>
        {admins.length === 0 ? <Text style={styles.sub}>No employee ADMIN accounts yet.</Text> : admins.map((a) => {
          const isExcluded = excludedIds.includes(a.id);
          return (
            <TouchableOpacity key={a.id} style={styles.compRow} onPress={() => toggleExcluded(a.id)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={styles.menuTitle}>{a.fullName} ({a.employeeId || '—'})</Text>
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: isExcluded ? '#B91C1C' : '#166534' }}>
                  {isExcluded ? 'EXCLUDED' : 'ELIGIBLE'}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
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
  const [range, setRange] = useState('30d');
  const [data, setData] = useState(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    staffApi.getSuperAdminAnalytics(token, { range }).then(setData).catch(() => {});
  }, [token, range]);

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
      <View style={staffStyles.chipBar}>
        <View style={staffStyles.row}>
          {['today', '7d', '30d'].map((r) => (
            <TouchableOpacity key={r} style={[staffStyles.chip, range === r && staffStyles.chipActive]} onPress={() => setRange(r)}>
              <Text style={[staffStyles.chipText, range === r && staffStyles.chipTextActive]}>{r.toUpperCase()}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      <Text style={staffStyles.disclaimer}>ℹ️ Call initiation counts do NOT equal connected calls or completed conversations.</Text>
      <GradientButton title={exporting ? 'Exporting…' : 'Export Excel Report (.xlsx)'} onPress={exportExcel} disabled={exporting} height={44} />

      <SectionCard title="Lead Ageing (Open Leads)">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {(data?.leadAgeing || []).map((a) => (
            <View key={a.label} style={{ alignItems: 'center', flex: 1 }}>
              <Text style={{ fontSize: 18, fontWeight: '900', color: a.label === '15+d' ? '#DC2626' : colors.navy }}>{a.value}</Text>
              <Text style={styles.sub}>{a.label}</Text>
            </View>
          ))}
        </View>
      </SectionCard>

      <SectionCard title="Admin Comparison">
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
  const [actionFilter, setActionFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffApi.getAuditLogs(token, { action: actionFilter.trim(), dateFrom: dateFrom.trim() });
      setLogs(res.logs || []);
    } finally {
      setLoading(false);
    }
  }, [token, actionFilter, dateFrom]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />
      <Text style={styles.title}>System Audit Logs</Text>
      <Text style={styles.sub}>Immutable log protected against Admin edits or deletion</Text>
      <View style={[staffStyles.row, { marginTop: 8, marginBottom: 4 }]}>
        <TextInput style={[staffStyles.input, { flex: 1.2, height: 38 }]} value={actionFilter} onChangeText={setActionFilter} placeholder="Action (e.g. LOGIN)" />
        <TextInput style={[staffStyles.input, { flex: 0.8, height: 38 }]} value={dateFrom} onChangeText={setDateFrom} placeholder="From YYYY-MM-DD" />
      </View>
      <View style={staffStyles.chipBar}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {['', 'LEAD_DETAILS_UPDATED', 'WHATSAPP_SHARED', 'BROADCAST_ALERT_SENT', 'LEAD_ASSIGNED'].map((act) => (
            <TouchableOpacity key={act || 'ALL'} style={[staffStyles.chip, actionFilter === act && staffStyles.chipActive]} onPress={() => setActionFilter(act)}>
              <Text style={[staffStyles.chipText, actionFilter === act && staffStyles.chipTextActive]}>{act || 'ALL'}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      {loading ? <LoadingState /> : logs.length === 0 ? <Text style={[styles.sub, { padding: 20, textAlign: 'center' }]}>No matching audit logs.</Text> : logs.map((l) => (
        <View key={l.id} style={[staffStyles.listCard, { marginTop: 6 }]}>
          <Text style={styles.menuTitle}>{l.action} ({l.entity_type} #{l.entity_id || '—'})</Text>
          <Text style={styles.sub}>{l.actor_name || 'System'} ({l.actor_role || '—'}) · {formatIST(l.created_at)}</Text>
        </View>
      ))}
    </ScreenShell>
  );
}

export function SASettingsScreen({ navigation }) {
  const { token, user, logout } = useStaffAuth();
  const [retention, setRetention] = useState('365');
  const [waCompany, setWaCompany] = useState('Loan Solutions');
  const [dailyCallTarget, setDailyCallTarget] = useState('50');
  const [notifOn, setNotifOn] = useState(true);

  useEffect(() => {
    staffApi.getSettings(token).then((r) => {
      const s = r.settings || {};
      setRetention(String(s.data_retention_days || 365));
      setWaCompany(s.whatsapp_company_name || 'Loan Solutions');
      setDailyCallTarget(String(s.daily_call_target || 50));
      setNotifOn(s.notifications_enabled !== false);
    }).catch(() => {});
  }, [token]);

  const save = async () => {
    try {
      await staffApi.updateSettings(token, {
        dataRetentionDays: Number(retention) || 365,
        whatsappCompanyName: waCompany.trim() || 'Loan Solutions',
        dailyCallTarget: Number(dailyCallTarget) || 50,
        notificationsEnabled: notifOn,
      });
      Alert.alert('Saved', 'System settings updated.');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />
      <Text style={styles.title}>System Settings</Text>
      <SectionCard title="Account">
        <Text style={styles.menuTitle}>{user?.fullName}</Text>
        <Text style={styles.sub}>{user?.email} · +91 {user?.phone} · Role: {user?.staffRole}</Text>
      </SectionCard>
      <SectionCard title="Operations & Retention">
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={styles.menuTitle}>In-App Notifications</Text>
          <Switch value={notifOn} onValueChange={setNotifOn} trackColor={{ false: '#CBD5E1', true: colors.bluePrimary }} />
        </View>
        <Text style={staffStyles.label}>Default WhatsApp Company Name</Text>
        <TextInput style={staffStyles.input} value={waCompany} onChangeText={setWaCompany} />
        <Text style={staffStyles.label}>Daily Call Target per Admin</Text>
        <TextInput style={staffStyles.input} keyboardType="number-pad" value={dailyCallTarget} onChangeText={setDailyCallTarget} />
        <Text style={staffStyles.label}>Audit Data Retention (days)</Text>
        <TextInput style={staffStyles.input} keyboardType="number-pad" value={retention} onChangeText={setRetention} />
        <GradientButton title="Save System Settings" onPress={save} height={44} style={{ marginTop: 12 }} />
      </SectionCard>
      <SectionCard title="Configuration Shortcuts">
        <TouchableOpacity style={styles.menuRow} onPress={() => navigation.navigate('SAAutoAssignSettings')}>
          <Text style={[styles.menuTitle, { flex: 1 }]}>Assignment &amp; Heartbeat Thresholds</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.navy} />
        </TouchableOpacity>
        {user?.canSwitchRole && (
          <TouchableOpacity
            style={[styles.menuRow, { borderColor: '#FDE68A', backgroundColor: '#FFFBEB' }]}
            onPress={() => {
              Alert.alert(
                'Switch to Admin View',
                'You will be signed out and must login again to load the Admin interface & permissions.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Switch & Logout',
                    onPress: async () => {
                      try {
                        await staffApi.switchMyRole(token, 'ADMIN');
                        await logout();
                      } catch (err) {
                        Alert.alert('Error', err.message);
                      }
                    },
                  },
                ]
              );
            }}
          >
            <View style={[styles.iconBox, { backgroundColor: '#FEF3C7' }]}>
              <Ionicons name="swap-horizontal" size={20} color="#B45309" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.menuTitle}>Switch to Admin View</Text>
              <Text style={styles.sub}>Opens Admin interface after re-login</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#B45309" />
          </TouchableOpacity>
        )}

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

