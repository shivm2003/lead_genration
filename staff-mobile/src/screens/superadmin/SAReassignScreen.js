import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { LoadingOverlay } from '../../components/AnimatedLoader';
import { useToast } from '../../components/ToastProvider';
import { SectionCard, StatusPill, LoadingState, EmptyState, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

export default function SAReassignScreen({ navigation, route }) {
  const { token } = useStaffAuth();
  const toast = useToast();
  const preselectId = route.params?.preselectLeadId || null;

  const [admins, setAdmins] = useState([]);
  const [fromAdminId, setFromAdminId] = useState('');
  const [toAdminId, setToAdminId] = useState(null);
  const [leads, setLeads] = useState([]);
  const [selectedIds, setSelectedIds] = useState(preselectId ? [preselectId] : []);
  const [reason, setReason] = useState('');
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadAdminsAndHistory = useCallback(async () => {
    try {
      const [aRes, hRes] = await Promise.all([
        staffApi.getAdmins(token),
        staffApi.getAssignmentHistory(token),
      ]);
      setAdmins((aRes.admins || []).filter((a) => a.isActive));
      setHistory(hRes.assignments || []);
    } catch {
      // ignore
    }
  }, [token]);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page: 1, limit: 50, assigned: 'assigned' };
      if (fromAdminId) params.adminId = fromAdminId;
      const res = await staffApi.getLeads(token, params);
      setLeads(res.leads || []);
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token, fromAdminId]);

  useEffect(() => { loadAdminsAndHistory(); }, [loadAdminsAndHistory]);
  useEffect(() => { loadLeads(); }, [loadLeads]);
  useFocusEffect(useCallback(() => {
    loadAdminsAndHistory();
    loadLeads();
  }, [loadAdminsAndHistory, loadLeads]));

  const toggleLead = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleReassign = async () => {
    if (selectedIds.length === 0) {
      Alert.alert('Select Leads', 'Choose at least one lead to reassign.');
      return;
    }
    if (!toAdminId) {
      Alert.alert('Destination Admin', 'Select the new admin who will receive these leads.');
      return;
    }
    if (!reason.trim()) {
      Alert.alert('Reason Required', 'Enter a reassignment reason for the audit log.');
      return;
    }

    setSaving(true);
    try {
      const res = await staffApi.bulkAssign(token, {
        leadIds: selectedIds,
        allocations: [{ adminId: toAdminId, count: selectedIds.length }],
        isReassign: true,
        reason: reason.trim(),
      });
      toast.show(`Reassigned ${res.assignedCount} lead(s)`, 'success');
      setSelectedIds([]);
      setReason('');
      await Promise.all([loadLeads(), loadAdminsAndHistory()]);
    } catch (err) {
      Alert.alert('Failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />
      <Text style={styles.title}>Reassign Leads</Text>
      <Text style={styles.sub}>Move assigned leads between admins while preserving full audit history</Text>

      <Text style={staffStyles.label}>Filter by Current Admin</Text>
      <View style={staffStyles.chipBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
          <TouchableOpacity style={[staffStyles.chip, !fromAdminId && staffStyles.chipActive]} onPress={() => setFromAdminId('')}>
            <Text style={[staffStyles.chipText, !fromAdminId && staffStyles.chipTextActive]}>All Assigned</Text>
          </TouchableOpacity>
          {admins.map((a) => (
            <TouchableOpacity key={a.id} style={[staffStyles.chip, fromAdminId === String(a.id) && staffStyles.chipActive]} onPress={() => setFromAdminId(String(a.id))}>
              <Text style={[staffStyles.chipText, fromAdminId === String(a.id) && staffStyles.chipTextActive]}>{a.fullName}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <SectionCard title={`Select Leads (${selectedIds.length} selected)`}>
        {loading ? <LoadingState /> : leads.length === 0 ? (
          <EmptyState title="No assigned leads" />
        ) : leads.slice(0, 25).map((l) => {
          const sel = selectedIds.includes(l.id);
          return (
            <TouchableOpacity key={l.id} style={styles.leadRow} onPress={() => toggleLead(l.id)}>
              <Ionicons name={sel ? 'checkbox' : 'square-outline'} size={20} color={sel ? colors.bluePrimary : colors.textMuted} />
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text style={styles.bold}>#{l.id} · {l.fullName}</Text>
                <Text style={styles.meta}>Current: {l.assignedAdminName || '—'} · +91 {l.phone}</Text>
              </View>
              <StatusPill status={l.status} />
            </TouchableOpacity>
          );
        })}
      </SectionCard>

      <SectionCard title="Destination Admin & Reason">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {admins.map((a) => (
            <TouchableOpacity
              key={a.id}
              style={[staffStyles.chip, toAdminId === a.id && staffStyles.chipActive]}
              onPress={() => setToAdminId(a.id)}
            >
              <Text style={[staffStyles.chipText, toAdminId === a.id && staffStyles.chipTextActive]}>
                {a.fullName} ({a.assignedLeads})
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={staffStyles.label}>Reassignment Reason *</Text>
        <TextInput
          style={staffStyles.input}
          value={reason}
          onChangeText={setReason}
          placeholder="e.g. Overdue follow-up escalation / workload rebalance"
          placeholderTextColor={colors.textPlaceholder}
        />
        <GradientButton
          title={saving ? 'Reassigning…' : `Reassign ${selectedIds.length} Lead(s)`}
          onPress={handleReassign}
          disabled={saving}
          height={46}
          style={{ marginTop: 12 }}
        />
      </SectionCard>

      {history.length > 0 && (
        <SectionCard title="Recent Assignment History">
          {history.slice(0, 10).map((h) => (
            <View key={h.id} style={styles.histRow}>
              <Text style={styles.bold}>Lead #{h.lead_id}: {h.previous_admin_name || 'Unassigned'} → {h.admin_name}</Text>
              <Text style={styles.meta}>{h.assignment_type} · {formatIST(h.assigned_at)}{h.reassignment_reason ? ` · ${h.reassignment_reason}` : ''}</Text>
            </View>
          ))}
        </SectionCard>
      )}
      <LoadingOverlay visible={saving} text="Reassigning leads…" subtext="Saving assignment & audit history" />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  leadRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  bold: { fontSize: 13, fontWeight: '800', color: colors.navy },
  meta: { fontSize: 11, color: colors.textSecondary, marginTop: 1 },
  histRow: { paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
});

