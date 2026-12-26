import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Modal, Alert, Linking, AppState, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { LoadingOverlay } from '../../components/AnimatedLoader';
import { useToast } from '../../components/ToastProvider';
import { SectionCard, StatusPill, LoadingState, EmptyState, formatINR, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const CALL_OUTCOMES = [
  'CONNECTED', 'NOT_ANSWERED', 'BUSY', 'SWITCHED_OFF',
  'INVALID_NUMBER', 'CALL_BACK_REQUIRED', 'CUSTOMER_INTERESTED', 'CUSTOMER_NOT_INTERESTED',
];

const QUICK_REMARKS = [
  'Asked to call after salary',
  'Comparing interest rates',
  'Documents pending on WhatsApp',
  'Ringing / no response',
  'Wrong number',
];

function computePresetDate(preset) {
  const now = new Date();
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const d = new Date(istMs);
  if (preset === '30m') {
    d.setUTCMinutes(d.getUTCMinutes() + 30);
  } else if (preset === 'today5') {
    d.setUTCHours(17, 0, 0, 0);
  } else if (preset === 'tmrw11') {
    d.setUTCDate(d.getUTCDate() + 1);
    d.setUTCHours(11, 0, 0, 0);
  } else if (preset === '3d') {
    d.setUTCDate(d.getUTCDate() + 3);
    d.setUTCHours(11, 0, 0, 0);
  }
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${min}` };
}

export default function AdminCallQueueScreen({ navigation }) {
  const { token } = useStaffAuth();
  const toast = useToast();
  const [queue, setQueue] = useState([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [savingText, setSavingText] = useState('');
  const callingLockRef = useRef(false);
  const pendingCallRef = useRef(null);

  const [outcomeModal, setOutcomeModal] = useState(null);
  const [outcome, setOutcome] = useState('CONNECTED');
  const [outcomeNotes, setOutcomeNotes] = useState('');
  const [autoStatus, setAutoStatus] = useState(true);
  const [fuDate, setFuDate] = useState('');
  const [fuTime, setFuTime] = useState('11:00');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffApi.getCallQueue(token, 30);
      setQueue(res.queue || []);
      setIndex(0);
    } catch (err) {
      Alert.alert('Queue Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && pendingCallRef.current) {
        const info = pendingCallRef.current;
        pendingCallRef.current = null;
        setOutcome('CONNECTED');
        setOutcomeNotes('');
        setFuDate('');
        setOutcomeModal(info);
      }
    });
    return () => sub.remove();
  }, []);

  const current = queue[index] || null;

  const startCall = async () => {
    if (!current || callingLockRef.current) return;
    callingLockRef.current = true;
    try {
      const idempotencyKey = `${current.id}-${Math.floor(Date.now() / 5000)}`;
      const res = await staffApi.initiateCall(token, current.id, idempotencyKey);
      pendingCallRef.current = { callEventId: res.callEventId, lead: current };
      await Linking.openURL(res.dialUrl);
    } catch (err) {
      pendingCallRef.current = null;
      Alert.alert('Call Failed', err.message);
    } finally {
      setTimeout(() => { callingLockRef.current = false; }, 1200);
    }
  };

  const applyPreset = (preset) => {
    const { date, time } = computePresetDate(preset);
    setFuDate(date);
    setFuTime(time);
  };

  const toggleHeart = async () => {
    if (!current) return;
    const next = !current.isHearted;
    setQueue((prev) => prev.map((x) => (x.id === current.id ? { ...x, isHearted: next } : x)));
    try {
      await staffApi.toggleLeadHeart(token, current.id, next);
      toast.show(next ? 'Added to Hearted Leads' : 'Removed from Hearted', 'success');
    } catch (err) {
      setQueue((prev) => prev.map((x) => (x.id === current.id ? { ...x, isHearted: !next } : x)));
      Alert.alert('Error', err.message);
    }
  };

  const submitOutcomeAndNext = async () => {
    if (!outcomeModal) return;
    setSavingText('Saving call outcome…');
    try {
      const leadId = outcomeModal.lead.id;
      await staffApi.recordCallOutcome(token, outcomeModal.callEventId, {
        outcome,
        notes: outcomeNotes.trim(),
      });

      if (autoStatus) {
        let nextStatus = null;
        if (outcome === 'CUSTOMER_INTERESTED') nextStatus = 'interested';
        else if (outcome === 'CUSTOMER_NOT_INTERESTED') nextStatus = 'not_interested';
        else if (outcome === 'INVALID_NUMBER') nextStatus = 'invalid';
        else if (outcome === 'CALL_BACK_REQUIRED') nextStatus = 'follow_up';
        if (nextStatus) {
          await staffApi.updateLeadStatus(token, leadId, {
            status: nextStatus,
            reason: outcomeNotes.trim() || `Call outcome: ${outcome}`,
          });
        }
      }

      if (fuDate && /^\d{4}-\d{2}-\d{2}$/.test(fuDate.trim())) {
        await staffApi.createFollowUp(token, {
          leadId,
          scheduledDate: fuDate.trim(),
          scheduledTime: fuTime.trim() || '11:00',
          notes: outcomeNotes.trim() || `Callback (${outcome})`,
        });
      }

      setOutcomeModal(null);
      toast.show('Outcome saved — moving to next lead', 'success');
      if (index + 1 < queue.length) {
        setIndex((i) => i + 1);
      } else {
        await loadQueue();
      }
    } catch (err) {
      Alert.alert('Save Error', err.message);
    } finally {
      setSavingText('');
    }
  };

  return (
    <ScreenShell>
      <BrandHeader
        showBack
        onBack={() => navigation.goBack()}
        rightSlot={
          <TouchableOpacity style={styles.refBtn} onPress={loadQueue}>
            <Ionicons name="refresh" size={18} color={colors.bluePrimary} />
          </TouchableOpacity>
        }
      />

      <Text style={styles.title}>Power Calling Queue</Text>
      <Text style={styles.sub}>Priority order: Overdue Follow-ups → New → Callbacks → Pending</Text>

      {loading ? (
        <LoadingState text="Building priority calling queue…" />
      ) : !current ? (
        <EmptyState
          icon="checkmark-done-circle"
          title="Queue cleared!"
          subtitle="All assigned priority leads have been handled."
        />
      ) : (
        <>
          <View style={styles.progressRow}>
            <Text style={styles.progressTxt}>Lead {index + 1} of {queue.length}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity onPress={toggleHeart} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name={current.isHearted ? 'heart' : 'heart-outline'} size={22} color={current.isHearted ? '#EF4444' : '#94A3B8'} />
              </TouchableOpacity>
              <StatusPill status={current.status} />
            </View>
          </View>

          <SectionCard
            title={`#${current.id} · ${current.fullName}`}
            subtitle={`+91 ${current.phone} · ${current.city || 'India'}`}
          >
            <Text style={styles.meta}>Loan: <Text style={styles.bold}>{current.loanType}</Text> · {formatINR(current.loanAmount)}</Text>
            {current.nextFollowUpAt ? <Text style={styles.fu}>Follow-up due: {formatIST(current.nextFollowUpAt)}</Text> : null}
            {current.remarks ? <Text style={styles.rem}>Last Remark: {current.remarks}</Text> : null}
            {current.whatsappSentCount > 0 ? (
              <View style={styles.waBadge}>
                <Ionicons name="checkmark-circle" size={13} color="#065F46" />
                <Text style={styles.waBadgeTxt}>WA Sent · {current.lastWhatsAppTemplateName || 'Custom'} ({current.whatsappSentCount}x)</Text>
              </View>
            ) : null}

            <GradientButton
              title="Call Customer Now"
              onPress={startCall}
              leftIcon={<Ionicons name="call" size={18} color={colors.white} />}
              height={48}
              style={{ marginTop: 14 }}
            />

            <View style={[staffStyles.row, { marginTop: 10 }]}>
              <TouchableOpacity
                style={[staffStyles.actionBtn, { backgroundColor: '#12B76A' }]}
                onPress={() => navigation.navigate('AdminLeadDetails', { leadId: current.id })}
              >
                <Ionicons name="logo-whatsapp" size={15} color={colors.white} />
                <Text style={[staffStyles.actionTxt, { color: colors.white }]}>Lead / WA</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[staffStyles.actionBtn, { backgroundColor: colors.blueTint }]}
                onPress={() => navigation.navigate('AdminLoanTools', { lead: current })}
              >
                <Ionicons name="calculator" size={15} color={colors.bluePrimary} />
                <Text style={[staffStyles.actionTxt, { color: colors.bluePrimary }]}>EMI Quote</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[staffStyles.actionBtn, { backgroundColor: '#F1F5F9' }]}
                onPress={() => {
                  if (index + 1 < queue.length) setIndex((i) => i + 1);
                  else loadQueue();
                }}
              >
                <Text style={[staffStyles.actionTxt, { color: colors.navy }]}>Skip →</Text>
              </TouchableOpacity>
            </View>
          </SectionCard>
        </>
      )}

      <Modal visible={Boolean(outcomeModal)} transparent animationType="slide" onRequestClose={() => setOutcomeModal(null)}>
        <KeyboardAvoidingView style={staffStyles.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView style={staffStyles.modalSheet} keyboardShouldPersistTaps="handled">
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>Disposition & Next Lead</Text>
              <TouchableOpacity onPress={() => setOutcomeModal(null)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <Text style={styles.meta}>Customer: {outcomeModal?.lead?.fullName}</Text>

            <Text style={staffStyles.label}>Call Outcome (Admin-entered)</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {CALL_OUTCOMES.map((o) => (
                <TouchableOpacity key={o} style={[staffStyles.chip, outcome === o && staffStyles.chipActive]} onPress={() => setOutcome(o)}>
                  <Text style={[staffStyles.chipText, outcome === o && staffStyles.chipTextActive]}>{o.replace(/_/g, ' ')}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={staffStyles.label}>Quick Remark Chips</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {QUICK_REMARKS.map((r) => (
                <TouchableOpacity key={r} style={staffStyles.chip} onPress={() => setOutcomeNotes(r)}>
                  <Text style={staffStyles.chipText}>{r}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={staffStyles.label}>1-Tap Callback Schedule (IST)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              <TouchableOpacity style={staffStyles.chip} onPress={() => applyPreset('30m')}><Text style={staffStyles.chipText}>In 30 mins</Text></TouchableOpacity>
              <TouchableOpacity style={staffStyles.chip} onPress={() => applyPreset('today5')}><Text style={staffStyles.chipText}>Today 5 PM</Text></TouchableOpacity>
              <TouchableOpacity style={staffStyles.chip} onPress={() => applyPreset('tmrw11')}><Text style={staffStyles.chipText}>Tomorrow 11 AM</Text></TouchableOpacity>
              <TouchableOpacity style={staffStyles.chip} onPress={() => applyPreset('3d')}><Text style={staffStyles.chipText}>In 3 Days</Text></TouchableOpacity>
            </ScrollView>
            {fuDate ? <Text style={styles.fu}>Scheduled callback: {fuDate} at {fuTime} IST</Text> : null}

            <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }} onPress={() => setAutoStatus((v) => !v)}>
              <Ionicons name={autoStatus ? 'checkbox' : 'square-outline'} size={20} color={colors.bluePrimary} />
              <Text style={styles.meta}>Auto-update lead status from outcome</Text>
            </TouchableOpacity>

            <TextInput
              style={[staffStyles.input, staffStyles.textarea, { marginTop: 8 }]}
              multiline
              value={outcomeNotes}
              onChangeText={setOutcomeNotes}
              placeholder="Call summary…"
            />
            <GradientButton title="Save & Next Lead →" onPress={submitOutcomeAndNext} height={46} style={{ marginTop: 12, marginBottom: 16 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      <LoadingOverlay visible={Boolean(savingText)} text={savingText || 'Saving…'} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  refBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderLight },
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 2, marginBottom: 10 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  progressTxt: { fontSize: 12.5, fontWeight: '800', color: colors.bluePrimary },
  meta: { fontSize: 12.5, color: colors.textSecondary, marginTop: 3 },
  bold: { fontWeight: '800', color: colors.navy },
  fu: { fontSize: 11.5, fontWeight: '700', color: '#6D28D9', marginTop: 5 },
  rem: { fontSize: 12, color: colors.navy, marginTop: 6, backgroundColor: '#F8FAFC', padding: 8, borderRadius: radii.sm },
  waBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#D1FAE5', alignSelf: 'flex-start' },
  waBadgeTxt: { fontSize: 11, fontWeight: '800', color: '#065F46' },
});

