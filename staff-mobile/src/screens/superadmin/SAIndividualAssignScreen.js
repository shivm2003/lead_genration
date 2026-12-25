import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { LoadingOverlay } from '../../components/AnimatedLoader';
import { useToast } from '../../components/ToastProvider';
import { SectionCard, formatINR, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

export default function SAIndividualAssignScreen({ navigation, route }) {
  const { token } = useStaffAuth();
  const toast = useToast();
  const lead = route.params?.lead;
  const [admins, setAdmins] = useState([]);
  const [history, setHistory] = useState([]);
  const [selectedAdminId, setSelectedAdminId] = useState(lead?.assignedAdminId || null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [aRes, hRes] = await Promise.all([
        staffApi.getAdmins(token),
        lead?.id ? staffApi.getLeadAssignmentHistory(token, lead.id) : Promise.resolve({ history: [] }),
      ]);
      setAdmins((aRes.admins || []).filter((a) => a.isActive));
      setHistory(hRes.history || []);
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  }, [token, lead?.id]);

  useEffect(() => { load(); }, [load]);

  const confirmAssign = async () => {
    if (!lead?.id || !selectedAdminId) {
      Alert.alert('Select Admin', 'Choose an active admin to assign this lead.');
      return;
    }
    setSaving(true);
    try {
      await staffApi.assignLead(token, lead.id, { adminId: selectedAdminId, reason: reason.trim() });
      toast.show('Lead assigned and admin notified', 'success');
      navigation.goBack();
    } catch (err) {
      Alert.alert('Assign Failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />
      <Text style={styles.title}>{lead?.assignedAdminId ? 'Reassign Lead' : 'Assign Lead'}</Text>

      {lead && (
        <SectionCard title={`#${lead.id} · ${lead.fullName}`} subtitle={`+91 ${lead.phone} · ${lead.loanType} · ${formatINR(lead.loanAmount)}`}>
          <Text style={styles.meta}>Current Admin: <Text style={{ fontWeight: '800', color: colors.navy }}>{lead.assignedAdminName || 'Unassigned'}</Text></Text>
        </SectionCard>
      )}

      <SectionCard title="Select Eligible Admin" subtitle="Showing current workload">
        {admins.map((a) => {
          const active = selectedAdminId === a.id;
          return (
            <TouchableOpacity
              key={a.id}
              style={[styles.adminRow, active && styles.adminRowActive]}
              onPress={() => setSelectedAdminId(a.id)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{a.fullName} {a.employeeId ? `(${a.employeeId})` : ''}</Text>
                <Text style={styles.meta}>{a.staffRole} · Assigned leads: {a.assignedLeads}</Text>
              </View>
              <View style={[styles.radio, active && styles.radioActive]} />
            </TouchableOpacity>
          );
        })}
      </SectionCard>

      <Text style={staffStyles.label}>Assignment / Reassignment Reason</Text>
      <TextInput
        style={staffStyles.input}
        value={reason}
        onChangeText={setReason}
        placeholder="Optional reason (recommended for reassignment)"
        placeholderTextColor={colors.textPlaceholder}
      />

      <GradientButton
        title={saving ? 'Saving…' : 'Confirm Assignment'}
        onPress={confirmAssign}
        disabled={saving}
        height={46}
        style={{ marginTop: 14 }}
      />
      <LoadingOverlay visible={saving} text="Assigning lead…" subtext="Updating lead & notifying admin" />

      {history.length > 0 && (
        <SectionCard title="Assignment History">
          {history.map((h) => (
            <View key={h.id} style={styles.histRow}>
              <Text style={styles.meta}>
                {h.previous_admin_name || 'Unassigned'} → <Text style={{ fontWeight: '800', color: colors.navy }}>{h.admin_name}</Text> ({h.assignment_type})
              </Text>
              <Text style={styles.sub}>{formatIST(h.assigned_at)}{h.reassignment_reason ? ` · ${h.reassignment_reason}` : ''}</Text>
            </View>
          ))}
        </SectionCard>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  name: { fontSize: 14, fontWeight: '800', color: colors.navy },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  sub: { fontSize: 10.5, color: colors.textMuted, marginTop: 1 },
  adminRow: { flexDirection: 'row', alignItems: 'center', padding: 11, borderRadius: radii.md, borderWidth: 1.2, borderColor: colors.borderLight, marginBottom: 7 },
  adminRowActive: { borderColor: colors.bluePrimary, backgroundColor: '#EFF6FF' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.border },
  radioActive: { borderColor: colors.bluePrimary, backgroundColor: colors.bluePrimary },
  histRow: { paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
});

