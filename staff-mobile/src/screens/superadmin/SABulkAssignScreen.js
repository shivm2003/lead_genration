import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Alert, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { LoadingOverlay } from '../../components/AnimatedLoader';
import { useToast } from '../../components/ToastProvider';
import { SectionCard, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const ALGOS = [
  { key: 'workload', label: 'Workload' },
  { key: 'round_robin', label: 'Round Robin' },
  { key: 'equal', label: 'Equal Split' },
  { key: 'capacity', label: 'Capacity' },
];

export default function SABulkAssignScreen({ route, navigation }) {
  const { token } = useStaffAuth();
  const toast = useToast();
  const passedIds = route.params?.selectedLeadIds || [];
  const [mode, setMode] = useState('auto');
  const [algorithm, setAlgorithm] = useState('workload');
  const [admins, setAdmins] = useState([]);
  const [manualCounts, setManualCounts] = useState({});
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadAdmins = useCallback(async () => {
    try {
      const res = await staffApi.getAdmins(token);
      setAdmins((res.admins || []).filter((a) => a.isActive && a.staffRole === 'ADMIN'));
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  }, [token]);

  useEffect(() => { loadAdmins(); }, [loadAdmins]);
  useFocusEffect(useCallback(() => { loadAdmins(); }, [loadAdmins]));

  const runPreview = async () => {
    setBusy(true);
    try {
      const res = await staffApi.autoAssign(token, {
        leadIds: passedIds.length > 0 ? passedIds : undefined,
        algorithm,
        preview: true,
      });
      setPreview(res);
    } catch (err) {
      Alert.alert('Preview Error', err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmAuto = async () => {
    setBusy(true);
    try {
      const res = await staffApi.autoAssign(token, {
        leadIds: passedIds.length > 0 ? passedIds : undefined,
        algorithm,
        preview: false,
      });
      setPreview(null);
      if (passedIds.length > 0) navigation.setParams({ selectedLeadIds: [] });
      toast.show(`Assigned ${res.assignedCount} lead(s)`, 'success');
      Alert.alert(
        'Distribution Complete',
        `Assigned: ${res.assignedCount}\nRemaining unassigned: ${res.unassignedCount}`
      );
      await loadAdmins();
    } catch (err) {
      Alert.alert('Assign Failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  const confirmManual = async () => {
    if (passedIds.length === 0) {
      Alert.alert('Select Leads', 'Go to Leads tab, select leads with checkboxes, then tap Bulk Assign.');
      return;
    }
    const allocations = Object.entries(manualCounts)
      .map(([adminId, c]) => ({ adminId: Number(adminId), count: Number.parseInt(c, 10) || 0 }))
      .filter((x) => x.count > 0);
    const total = allocations.reduce((s, a) => s + a.count, 0);
    if (total !== passedIds.length) {
      Alert.alert('Mismatch', `Manual total (${total}) must equal selected leads (${passedIds.length}).`);
      return;
    }
    setBusy(true);
    try {
      const res = await staffApi.bulkAssign(token, { leadIds: passedIds, allocations });
      navigation.setParams({ selectedLeadIds: [] });
      toast.show(`Assigned ${res.assignedCount} lead(s)`, 'success');
      Alert.alert('Assigned', `Successfully assigned ${res.assignedCount} lead(s).`);
      await loadAdmins();
    } catch (err) {
      Alert.alert('Assign Failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenShell hasTabBar>
      <BrandHeader
        rightSlot={
          <TouchableOpacity onPress={() => navigation.navigate('SAAutoAssignSettings')}>
            <Text style={{ fontSize: 11.5, fontWeight: '800', color: colors.bluePrimary }}>Rules</Text>
          </TouchableOpacity>
        }
      />

      <Text style={styles.title}>Bulk &amp; Auto Assignment</Text>
      <Text style={styles.sub}>
        {passedIds.length > 0 ? `${passedIds.length} selected lead(s) ready` : 'Auto-assigns unassigned leads in database'}
      </Text>

      <View style={[staffStyles.row, { marginTop: 10 }]}>
        <TouchableOpacity style={[styles.modeBtn, mode === 'auto' && styles.modeBtnActive]} onPress={() => setMode('auto')}>
          <Text style={[styles.modeTxt, mode === 'auto' && { color: colors.white }]}>Automatic</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.modeBtn, mode === 'manual' && styles.modeBtnActive]} onPress={() => setMode('manual')}>
          <Text style={[styles.modeTxt, mode === 'manual' && { color: colors.white }]}>Manual Split</Text>
        </TouchableOpacity>
      </View>

      {mode === 'auto' ? (
        <SectionCard title="Automatic Algorithm" subtitle="Uses transactional row locks to prevent race conditions">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
            {ALGOS.map((a) => (
              <TouchableOpacity
                key={a.key}
                style={[staffStyles.chip, algorithm === a.key && staffStyles.chipActive]}
                onPress={() => { setAlgorithm(a.key); setPreview(null); }}
              >
                <Text style={[staffStyles.chipText, algorithm === a.key && staffStyles.chipTextActive]}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <GradientButton title={busy ? 'Calculating…' : 'Preview Distribution'} onPress={runPreview} disabled={busy} height={44} style={{ marginTop: 12 }} />

          {preview && (
            <View style={styles.previewBox}>
              <Text style={styles.previewTitle}>
                Preview: {preview.assignments?.length || 0} will assign · {preview.unassignedCount || 0} stay unassigned
              </Text>
              {(preview.summary || []).map((s) => (
                <View key={s.adminId} style={styles.sumRow}>
                  <Text style={styles.meta}>{s.fullName}</Text>
                  <Text style={styles.bold}>{s.previousCount} → +{s.newlyAssigned} ({s.totalAfter})</Text>
                </View>
              ))}
              <GradientButton title="Confirm & Assign Now" onPress={confirmAuto} disabled={busy} height={44} style={{ marginTop: 10 }} />
            </View>
          )}
        </SectionCard>
      ) : (
        <SectionCard title="Manual Distribution" subtitle={`Enter counts totaling ${passedIds.length}`}>
          {admins.map((a) => (
            <View key={a.id} style={styles.sumRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.bold}>{a.fullName}</Text>
                <Text style={styles.meta}>Current workload: {a.assignedLeads}</Text>
              </View>
              <TextInput
                style={[staffStyles.input, { width: 84, textAlign: 'center', height: 40 }]}
                keyboardType="number-pad"
                placeholder="0"
                value={manualCounts[a.id] || ''}
                onChangeText={(t) => setManualCounts((p) => ({ ...p, [a.id]: t.replace(/\D/g, '') }))}
              />
            </View>
          ))}
          <GradientButton title="Confirm Manual Split" onPress={confirmManual} disabled={busy} height={46} style={{ marginTop: 12 }} />
        </SectionCard>
      )}

      <SectionCard title="Eligible Active Admins">
        {admins.length === 0 ? (
          <Text style={styles.meta}>No active ADMIN accounts yet. Create one in Manage Admins.</Text>
        ) : admins.map((a) => (
          <View key={a.id} style={styles.sumRow}>
            <Text style={styles.bold}>{a.fullName} ({a.employeeId || '—'})</Text>
            <Text style={styles.meta}>{a.assignedLeads} assigned</Text>
          </View>
        ))}
      </SectionCard>
      <LoadingOverlay visible={busy} text="Distributing leads…" subtext="Updating admin workloads & assignment history" />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  modeBtn: { flex: 1, paddingVertical: 10, borderRadius: radii.md, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, alignItems: 'center' },
  modeBtnActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  modeTxt: { fontSize: 13, fontWeight: '800', color: colors.navy },
  previewBox: { marginTop: 12, padding: 12, borderRadius: radii.md, backgroundColor: '#F0F7FF', borderWidth: 1, borderColor: colors.border },
  previewTitle: { fontSize: 12.5, fontWeight: '800', color: colors.navy, marginBottom: 6 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  bold: { fontSize: 13, fontWeight: '800', color: colors.navy },
  meta: { fontSize: 11.5, color: colors.textSecondary },
});

