import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, Alert, StyleSheet } from 'react-native';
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

export default function SACallAuditScreen({ navigation }) {
  const { token } = useStaffAuth();
  const [calls, setCalls] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffApi.getCallAudit(token, { search: search.trim() });
      setCalls(res.calls || []);
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token, search]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const path = `${FileSystem.cacheDirectory}call-audit-${Date.now()}.csv`;
      const dl = await FileSystem.downloadAsync(
        `${API_BASE_URL}/api/staff/superadmin/calls/export.csv`,
        path,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(dl.uri, { mimeType: 'text/csv', dialogTitle: 'Export Call Audit CSV' });
      } else {
        Alert.alert('Saved', `CSV downloaded to ${dl.uri}`);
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
          <TouchableOpacity style={styles.expBtn} onPress={exportCsv} disabled={exporting}>
            <Ionicons name="download" size={18} color={colors.white} />
          </TouchableOpacity>
        }
      />

      <Text style={styles.title}>Call Audit Logs</Text>
      <Text style={staffStyles.disclaimer}>
        ⚠️ Super Admin Only — Server-recorded UTC/IST dialler initiation timestamps. A tel: launch does NOT prove a call connected or its duration.
      </Text>

      <TextInput
        style={[staffStyles.input, { marginBottom: 10 }]}
        placeholder="Search mobile, customer, or admin…"
        placeholderTextColor={colors.textPlaceholder}
        value={search}
        onChangeText={setSearch}
      />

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

