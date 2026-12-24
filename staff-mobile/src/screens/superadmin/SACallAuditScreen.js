import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import { LoadingState, EmptyState, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi, API_BASE_URL } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const OUTCOME_FILTERS = ['', 'CONNECTED', 'NOT_ANSWERED', 'BUSY', 'CUSTOMER_INTERESTED', 'CUSTOMER_NOT_INTERESTED'];

export default function SACallAuditScreen({ navigation }) {
  const { token } = useStaffAuth();
  const [calls, setCalls] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [adminId, setAdminId] = useState('');
  const [outcome, setOutcome] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, aRes] = await Promise.all([
        staffApi.getCallAudit(token, { search: search.trim(), adminId, outcome, dateFrom, dateTo }),
        staffApi.getAdmins(token).catch(() => ({ admins: [] })),
      ]);
      setCalls(res.calls || []);
      setAdmins(aRes.admins || []);
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token, search, adminId, outcome, dateFrom, dateTo]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const exportFile = async (format) => {
    setExporting(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (adminId) qs.set('adminId', adminId);
      if (outcome) qs.set('outcome', outcome);
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);
      const path = `${FileSystem.cacheDirectory}call-audit-${Date.now()}.${format}`;
      const dl = await FileSystem.downloadAsync(
        `${API_BASE_URL}/api/staff/superadmin/calls/export.${format}?${qs.toString()}`,
        path,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(dl.uri, {
          mimeType: format === 'csv' ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          dialogTitle: `Export Call Audit (${format.toUpperCase()})`,
        });
      } else {
        Alert.alert('Saved', `Downloaded to ${dl.uri}`);
      }
    } catch (err) {
      Alert.alert('Export Error', err.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScreenShell>
      <BrandHeader
        showBack
        onBack={() => navigation.goBack()}
        rightSlot={
          <View style={staffStyles.row}>
            <TouchableOpacity style={styles.expBtn} onPress={() => exportFile('csv')} disabled={exporting}>
              <Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>CSV</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.expBtn, { backgroundColor: colors.bluePrimary }]} onPress={() => exportFile('xlsx')} disabled={exporting}>
              <Text style={{ color: '#fff', fontSize: 9.5, fontWeight: '900' }}>XLSX</Text>
            </TouchableOpacity>
          </View>
        }
      />

      <Text style={styles.title}>Call Audit Logs</Text>
      <Text style={staffStyles.disclaimer}>
        ⚠️ Super Admin Only — Server-recorded UTC/IST dialler initiation timestamps. A tel: launch does NOT prove a call connected or its duration.
      </Text>

      <TextInput
        style={[staffStyles.input, { marginBottom: 6 }]}
        placeholder="Search mobile, customer, or admin…"
        placeholderTextColor={colors.textPlaceholder}
        value={search}
        onChangeText={setSearch}
      />

      <View style={[staffStyles.row, { marginBottom: 6 }]}>
        <TextInput style={[staffStyles.input, { flex: 1, height: 38 }]} value={dateFrom} onChangeText={setDateFrom} placeholder="From YYYY-MM-DD" />
        <TextInput style={[staffStyles.input, { flex: 1, height: 38 }]} value={dateTo} onChangeText={setDateTo} placeholder="To YYYY-MM-DD" />
      </View>

      <View style={staffStyles.chipBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
          <TouchableOpacity style={[staffStyles.chip, !adminId && staffStyles.chipActive]} onPress={() => setAdminId('')}>
            <Text style={[staffStyles.chipText, !adminId && staffStyles.chipTextActive]}>All Admins</Text>
          </TouchableOpacity>
          {admins.map((a) => (
            <TouchableOpacity key={a.id} style={[staffStyles.chip, adminId === String(a.id) && staffStyles.chipActive]} onPress={() => setAdminId(String(a.id))}>
              <Text style={[staffStyles.chipText, adminId === String(a.id) && staffStyles.chipTextActive]}>{a.fullName}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <View style={staffStyles.chipBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
          {OUTCOME_FILTERS.map((o) => (
            <TouchableOpacity key={o || 'all'} style={[staffStyles.chip, outcome === o && staffStyles.chipActive]} onPress={() => setOutcome(o)}>
              <Text style={[staffStyles.chipText, outcome === o && staffStyles.chipTextActive]}>{o ? o.replace(/_/g, ' ') : 'All Outcomes'}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading && calls.length === 0 ? (
        <LoadingState />
      ) : calls.length === 0 ? (
        <EmptyState icon="call-outline" title="No call events yet" subtitle="App-initiated calls will appear here with server timestamps." />
      ) : calls.map((c) => (
        <View key={c.id} style={staffStyles.listCard}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={styles.name}>Event #{c.id} · Lead #{c.lead_id}</Text>
            <View style={styles.outcomeBadge}>
              <Text style={styles.outcomeTxt}>{c.call_outcome ? c.call_outcome.replace(/_/g, ' ') : 'DIALLER OPENED'}</Text>
            </View>
          </View>
          <Text style={styles.meta}>Customer: {c.customer_name} (+91 {c.mobile_number})</Text>
          <Text style={styles.meta}>Admin: {c.admin_name} ({c.employee_id || '—'})</Text>
          <Text style={styles.ts}>Initiated: {formatIST(c.call_initiated_at)}</Text>
          <Text style={styles.sub}>UTC: {c.call_initiated_at ? new Date(c.call_initiated_at).toISOString() : '—'}</Text>
          {c.outcome_notes ? <Text style={styles.meta}>Notes: {c.outcome_notes}</Text> : null}
        </View>
      ))}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  expBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.tealPrimary, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginVertical: 6 },
  name: { fontSize: 14, fontWeight: '800', color: colors.navy },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  ts: { fontSize: 12, fontWeight: '800', color: colors.bluePrimary, marginTop: 4 },
  sub: { fontSize: 10.5, color: colors.textMuted },
  outcomeBadge: { backgroundColor: '#EEF2FF', paddingHorizontal: 8, paddingVertical: 3, borderRadius: radii.pill },
  outcomeTxt: { fontSize: 9.5, fontWeight: '800', color: '#3730A3' },
});

