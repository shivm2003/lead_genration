import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, Alert, Linking, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { SectionCard, StatusPill, LoadingState, formatINR, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const STATUSES = ['new', 'pending', 'interested', 'follow_up', 'not_interested', 'converted', 'invalid', 'do_not_contact'];

export default function AdminLeadDetailsScreen({ navigation, route }) {
  const { token, isSuperAdmin } = useStaffAuth();
  const leadId = route.params?.leadId;
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [reason, setReason] = useState('');
  const [fuDate, setFuDate] = useState('');
  const [fuTime, setFuTime] = useState('11:00');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffApi.getLeadDetail(token, leadId);
      setDetail(res);
      setNewStatus(res.lead?.status || 'new');
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token, leadId]);

  useEffect(() => { load(); }, [load]);

  const updateStatus = async () => {
    try {
      await staffApi.updateLeadStatus(token, leadId, { status: newStatus, reason });
      setReason('');
      Alert.alert('Updated', 'Lead status updated.');
      load();
    } catch (err) {
      Alert.alert('Update Error', err.message);
    }
  };

  const addNote = async () => {
    if (!note.trim()) return;
    try {
      await staffApi.addLeadNote(token, leadId, note.trim());
      setNote('');
      load();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const addFollowUp = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fuDate.trim())) {
      Alert.alert('Date Format', 'Enter follow-up date as YYYY-MM-DD (e.g. 2026-12-26).');
      return;
    }
    try {
      await staffApi.createFollowUp(token, { leadId, scheduledDate: fuDate.trim(), scheduledTime: fuTime.trim(), notes: reason });
      setFuDate('');
      Alert.alert('Scheduled', 'Follow-up added.');
      load();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const callNow = async () => {
    try {
      const res = await staffApi.initiateCall(token, leadId, `${leadId}-${Math.floor(Date.now() / 5000)}`);
      await Linking.openURL(res.dialUrl);
    } catch (err) {
      Alert.alert('Call Failed', err.message);
    }
  };

  if (loading || !detail?.lead) return <ScreenShell><BrandHeader showBack onBack={() => navigation.goBack()} /><LoadingState /></ScreenShell>;
  const lead = detail.lead;

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />

      <SectionCard title={lead.fullName} subtitle={`Lead #${lead.id} · +91 ${lead.phone}`} right={<StatusPill status={lead.status} />}>
        <Text style={styles.meta}>Loan: {lead.loanType} · {formatINR(lead.loanAmount)}</Text>
        <Text style={styles.meta}>City/State: {lead.city || '—'} {lead.state || ''} {lead.pincode || ''}</Text>
        {lead.email ? <Text style={styles.meta}>Email: {lead.email}</Text> : null}
        {lead.companyName ? <Text style={styles.meta}>Company: {lead.companyName} ({lead.employmentType || '—'})</Text> : null}
        {lead.remarks ? <Text style={styles.rem}>Remark: {lead.remarks}</Text> : null}

        <View style={[staffStyles.row, { marginTop: 10 }]}>
          <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: colors.navy }]} onPress={callNow}>
            <Ionicons name="call" size={14} color={colors.white} />
            <Text style={[staffStyles.actionTxt, { color: colors.white }]}>Call Customer</Text>
          </TouchableOpacity>
          {isSuperAdmin && (
            <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: colors.blueTint }]} onPress={() => navigation.navigate('SAIndividualAssign', { lead })}>
              <Text style={[staffStyles.actionTxt, { color: colors.bluePrimary }]}>Reassign</Text>
            </TouchableOpacity>
          )}
        </View>
      </SectionCard>

      <SectionCard title="Update Lead Status">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {STATUSES.map((s) => (
            <TouchableOpacity key={s} style={[staffStyles.chip, newStatus === s && staffStyles.chipActive]} onPress={() => setNewStatus(s)}>
              <Text style={[staffStyles.chipText, newStatus === s && staffStyles.chipTextActive]}>{s.replace(/_/g, ' ').toUpperCase()}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput style={[staffStyles.input, { marginTop: 8 }]} value={reason} onChangeText={setReason} placeholder="Reason / remark (required for Not Interested / Invalid / DNC)" />
        <GradientButton title="Save Status" onPress={updateStatus} height={42} style={{ marginTop: 8 }} />
      </SectionCard>

      <SectionCard title="Schedule Follow-Up">
        <View style={staffStyles.row}>
          <TextInput style={[staffStyles.input, { flex: 1.3 }]} value={fuDate} onChangeText={setFuDate} placeholder="YYYY-MM-DD" />
          <TextInput style={[staffStyles.input, { flex: 0.7 }]} value={fuTime} onChangeText={setFuTime} placeholder="11:00" />
        </View>
        <GradientButton title="Add Follow-Up" onPress={addFollowUp} height={42} style={{ marginTop: 8 }} />
      </SectionCard>

      <SectionCard title="Add Customer Note">
        <TextInput style={staffStyles.input} value={note} onChangeText={setNote} placeholder="Write interaction note…" />
        <GradientButton title="Save Note" onPress={addNote} height={42} style={{ marginTop: 8 }} />
      </SectionCard>

      <SectionCard title="Interaction History">
        {(detail.notes || []).length === 0 ? <Text style={styles.meta}>No notes yet.</Text> : (detail.notes || []).map((n) => (
          <View key={n.id} style={styles.histRow}>
            <Text style={styles.histTxt}>{n.content}</Text>
            <Text style={styles.sub}>{n.created_by} · {formatIST(n.created_at)}</Text>
          </View>
        ))}
        {(detail.callEvents || []).map((c) => (
          <View key={`c-${c.id}`} style={styles.histRow}>
            <Text style={styles.histTxt}>Call Event #{c.id}: {c.call_outcome || 'DIALLER_OPENED'}</Text>
            {isSuperAdmin && c.call_initiated_at ? (
              <Text style={styles.sub}>Initiated (SA Only): {formatIST(c.call_initiated_at)}</Text>
            ) : null}
          </View>
        ))}
      </SectionCard>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  rem: { fontSize: 12.5, color: colors.navy, marginTop: 6, backgroundColor: '#F8FAFC', padding: 8, borderRadius: radii.sm },
  histRow: { paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  histTxt: { fontSize: 12.5, fontWeight: '700', color: colors.navy },
  sub: { fontSize: 10.5, color: colors.textMuted, marginTop: 1 },
});

