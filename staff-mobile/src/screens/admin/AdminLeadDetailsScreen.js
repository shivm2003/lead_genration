import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, Modal, ScrollView, Alert, Linking, AppState, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { LoadingOverlay } from '../../components/AnimatedLoader';
import { useToast } from '../../components/ToastProvider';
import { SectionCard, StatusPill, LoadingState, formatINR, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const STATUSES = ['new', 'pending', 'interested', 'follow_up', 'not_interested', 'converted', 'invalid', 'do_not_contact'];
const CALL_OUTCOMES = [
  'CONNECTED', 'NOT_ANSWERED', 'BUSY', 'SWITCHED_OFF',
  'INVALID_NUMBER', 'CALL_BACK_REQUIRED', 'CUSTOMER_INTERESTED', 'CUSTOMER_NOT_INTERESTED',
];

export default function AdminLeadDetailsScreen({ navigation, route }) {
  const { token, isSuperAdmin } = useStaffAuth();
  const toast = useToast();
  const leadId = route.params?.leadId;
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [reason, setReason] = useState('');
  const [fuDate, setFuDate] = useState('');
  const [fuTime, setFuTime] = useState('11:00');
  const pendingCallRef = useRef(null);
  const [outcomeModal, setOutcomeModal] = useState(null);
  const [outcome, setOutcome] = useState('CONNECTED');
  const [outcomeNotes, setOutcomeNotes] = useState('');
  const [waOpen, setWaOpen] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [selectedTpl, setSelectedTpl] = useState(null);
  const [waMessage, setWaMessage] = useState('');
  const [savingText, setSavingText] = useState('');
  const [documents, setDocuments] = useState([]);
  const [editOpen, setEditOpen] = useState(false);
  const [edLoanType, setEdLoanType] = useState('');
  const [edLoanAmount, setEdLoanAmount] = useState('');
  const [edCity, setEdCity] = useState('');
  const [edEmpType, setEdEmpType] = useState('');
  const [edCompany, setEdCompany] = useState('');
  const [edAltPhone, setEdAltPhone] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, docRes] = await Promise.all([
        staffApi.getLeadDetail(token, leadId),
        staffApi.getLeadDocuments(token, leadId).catch(() => ({ documents: [] })),
      ]);
      setDetail(res);
      setNewStatus(res.lead?.status || 'new');
      setDocuments(docRes.documents || []);
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token, leadId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && pendingCallRef.current) {
        const info = pendingCallRef.current;
        pendingCallRef.current = null;
        setOutcome('CONNECTED');
        setOutcomeNotes('');
        setOutcomeModal(info);
      }
    });
    return () => sub.remove();
  }, []);

  const updateStatus = async () => {
    setSavingText('Updating lead status…');
    try {
      await staffApi.updateLeadStatus(token, leadId, { status: newStatus, reason });
      setReason('');
      toast.show('Lead status updated', 'success');
      await load();
    } catch (err) {
      Alert.alert('Update Error', err.message);
    } finally {
      setSavingText('');
    }
  };

  const addNote = async () => {
    if (!note.trim()) return;
    setSavingText('Saving note…');
    try {
      await staffApi.addLeadNote(token, leadId, note.trim());
      setNote('');
      toast.show('Note saved', 'success');
      await load();
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setSavingText('');
    }
  };

  const addFollowUp = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fuDate.trim())) {
      Alert.alert('Date Format', 'Enter follow-up date as YYYY-MM-DD (e.g. 2026-12-26).');
      return;
    }
    setSavingText('Scheduling follow-up…');
    try {
      await staffApi.createFollowUp(token, { leadId, scheduledDate: fuDate.trim(), scheduledTime: fuTime.trim(), notes: reason });
      setFuDate('');
      toast.show('Follow-up scheduled', 'success');
      await load();
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setSavingText('');
    }
  };

  const callNow = async () => {
    try {
      const res = await staffApi.initiateCall(token, leadId, `${leadId}-${Math.floor(Date.now() / 5000)}`);
      pendingCallRef.current = { callEventId: res.callEventId };
      await Linking.openURL(res.dialUrl);
    } catch (err) {
      pendingCallRef.current = null;
      Alert.alert('Call Failed', err.message);
    }
  };

  const submitOutcome = async () => {
    if (!outcomeModal) return;
    try {
      await staffApi.recordCallOutcome(token, outcomeModal.callEventId, { outcome, notes: outcomeNotes });
      setOutcomeModal(null);
      Alert.alert('Saved', 'Call outcome recorded.');
      load();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const openEditDetails = () => {
    const l = detail?.lead;
    if (!l) return;
    setEdLoanType(l.loanType || '');
    setEdLoanAmount(l.loanAmount ? String(l.loanAmount) : '');
    setEdCity(l.city || '');
    setEdEmpType(l.employmentType || '');
    setEdCompany(l.companyName || '');
    setEdAltPhone(l.alternateMobile || '');
    setEditOpen(true);
  };

  const saveEditDetails = async () => {
    setSavingText('Updating loan details…');
    try {
      await staffApi.updateLeadDetails(token, leadId, {
        loanType: edLoanType,
        loanAmount: edLoanAmount,
        city: edCity,
        employmentType: edEmpType,
        companyName: edCompany,
        alternateMobile: edAltPhone,
      });
      setEditOpen(false);
      toast.show('Lead details updated', 'success');
      await load();
    } catch (err) {
      Alert.alert('Update Error', err.message);
    } finally {
      setSavingText('');
    }
  };

  const cycleDocStatus = async (doc) => {
    const nextMap = { pending: 'received', received: 'verified', verified: 'pending' };
    const nextStatus = nextMap[doc.docStatus] || 'received';
    setDocuments((prev) => prev.map((d) => (d.docKey === doc.docKey ? { ...d, docStatus: nextStatus } : d)));
    try {
      await staffApi.updateLeadDocument(token, leadId, {
        docKey: doc.docKey,
        docLabel: doc.docLabel,
        docStatus: nextStatus,
      });
    } catch (err) {
      Alert.alert('Document Error', err.message);
      load();
    }
  };

  const requestPendingDocsOnWa = async () => {
    const pending = documents.filter((d) => d.docStatus === 'pending');
    if (pending.length === 0) {
      toast.show('All checklist documents received!', 'success');
      return;
    }
    const lead = detail?.lead;
    const msg = [
      `Hello ${lead?.fullName || 'Customer'},`,
      '',
      `To process your ${lead?.loanType || 'Loan'} application with Loan Solutions, kindly share the following pending documents:`,
      ...pending.map((d, i) => `${i + 1}. ${d.docLabel}`),
      '',
      'You can reply directly here on WhatsApp. Thank you!',
    ].join('\n');
    try {
      const res = await staffApi.logWhatsAppActivity(token, { leadId, message: msg });
      toast.show('Pending docs reminder logged', 'success');
      await Linking.openURL(res.waUrl);
      load();
    } catch (err) {
      Alert.alert('WhatsApp Error', err.message);
    }
  };

  const applyFollowUpPreset = (daysOffset, timeStr) => {
    const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
    ist.setUTCDate(ist.getUTCDate() + daysOffset);
    const yyyy = ist.getUTCFullYear();
    const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(ist.getUTCDate()).padStart(2, '0');
    setFuDate(`${yyyy}-${mm}-${dd}`);
    setFuTime(timeStr);
  };

  const toggleHeart = async () => {
    const leadObj = detail?.lead;
    if (!leadObj) return;
    const next = !leadObj.isHearted;
    setDetail((prev) => ({ ...prev, lead: { ...prev.lead, isHearted: next } }));
    try {
      await staffApi.toggleLeadHeart(token, leadObj.id, next);
      toast.show(next ? 'Added to Hearted Leads' : 'Removed from Hearted', 'success');
    } catch (err) {
      setDetail((prev) => ({ ...prev, lead: { ...prev.lead, isHearted: !next } }));
      Alert.alert('Error', err.message);
    }
  };

  const openWa = async () => {
    setWaOpen(true);
    setSelectedTpl(null);
    setWaMessage(`Hello ${detail?.lead?.fullName || 'Customer'}, greetings from Loan Solutions!`);
    const r = await staffApi.getWhatsAppTemplates(token).catch(() => ({ templates: [] }));
    setTemplates(r.templates || []);
  };

  const pickTpl = async (tpl) => {
    setSelectedTpl(tpl);
    try {
      const res = await staffApi.prepareWhatsAppMessage(token, leadId, tpl.id);
      setWaMessage(res.message);
    } catch (err) {
      Alert.alert('Template Error', err.message);
    }
  };

  const sendWa = async () => {
    try {
      const res = await staffApi.logWhatsAppActivity(token, {
        leadId,
        templateId: selectedTpl?.id || null,
        templateVersion: selectedTpl?.version || null,
        message: waMessage.trim(),
      });
      setWaOpen(false);
      toast.show('Marked as WhatsApp Sent', 'success');
      await Linking.openURL(res.waUrl);
      load();
    } catch (err) {
      Alert.alert('WhatsApp Error', err.message);
    }
  };

  if (loading || !detail?.lead) return <ScreenShell><BrandHeader showBack onBack={() => navigation.goBack()} /><LoadingState /></ScreenShell>;
  const lead = detail.lead;

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />

      <SectionCard
        title={lead.fullName}
        subtitle={`Lead #${lead.id} · +91 ${lead.phone}`}
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity onPress={toggleHeart} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name={lead.isHearted ? 'heart' : 'heart-outline'} size={22} color={lead.isHearted ? '#EF4444' : '#94A3B8'} />
            </TouchableOpacity>
            <StatusPill status={lead.status} />
          </View>
        }
      >
        <Text style={styles.meta}>Loan: {lead.loanType} · {formatINR(lead.loanAmount)}</Text>
        <Text style={styles.meta}>City/State: {lead.city || '—'} {lead.state || ''} {lead.pincode || ''}</Text>
        {lead.email ? <Text style={styles.meta}>Email: {lead.email}</Text> : null}
        {lead.companyName ? <Text style={styles.meta}>Company: {lead.companyName} ({lead.employmentType || '—'})</Text> : null}
        {lead.remarks ? <Text style={styles.rem}>Remark: {lead.remarks}</Text> : null}
        {(lead.callbackRequested || lead.isDirectCustomerEnquiry) && (
          <View style={styles.cbBanner}>
            <Ionicons name="phone-portrait" size={15} color="#9F1239" />
            <View style={{ flex: 1 }}>
              <Text style={styles.cbTitle}>
                {lead.callbackRequested ? `Customer Callback Requested (${lead.callbackSlot || 'Anytime'})` : 'Direct Customer App Enquiry'}
              </Text>
              {lead.callbackNote ? <Text style={styles.cbNote}>Note: {lead.callbackNote}</Text> : null}
            </View>
          </View>
        )}
        {lead.callCount > 0 ? (
          <View style={styles.callBadge}>
            <Ionicons name="call" size={13} color="#1D4ED8" />
            <Text style={styles.callBadgeTxt}>
              Called · {String(lead.lastCallOutcome || 'DIALLER_OPENED').replace(/_/g, ' ')} ({lead.callCount}x)
              {isSuperAdmin && lead.lastCallAt ? ` · ${formatIST(lead.lastCallAt)}` : ''}
            </Text>
          </View>
        ) : (
          <View style={styles.notCalledBadge}>
            <Text style={styles.notCalledTxt}>Not Called Yet</Text>
          </View>
        )}
        {lead.whatsappSentCount > 0 && (
          <View style={styles.waBadge}>
            <Ionicons name="checkmark-circle" size={14} color="#065F46" />
            <Text style={styles.waBadgeTxt}>
              WA Sent · {lead.lastWhatsAppTemplateName || 'Custom Message'} ({lead.whatsappSentCount}x) · {formatIST(lead.lastWhatsAppAt)}
            </Text>
          </View>
        )}

        <View style={[staffStyles.row, { marginTop: 10 }]}>
          <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: colors.navy }]} onPress={callNow}>
            <Ionicons name="call" size={14} color={colors.white} />
            <Text style={[staffStyles.actionTxt, { color: colors.white }]}>Call</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#12B76A' }]} onPress={openWa}>
            <Ionicons name="logo-whatsapp" size={14} color={colors.white} />
            <Text style={[staffStyles.actionTxt, { color: colors.white }]}>WhatsApp</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#EEF2FF' }]} onPress={openEditDetails}>
            <Ionicons name="create-outline" size={14} color="#4338CA" />
            <Text style={[staffStyles.actionTxt, { color: '#4338CA' }]}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#ECFDF5' }]} onPress={() => navigation.navigate('AdminLoanTools', { lead })}>
            <Ionicons name="calculator" size={14} color="#065F46" />
            <Text style={[staffStyles.actionTxt, { color: '#065F46' }]}>EMI</Text>
          </TouchableOpacity>
          {isSuperAdmin && (
            <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: colors.blueTint }]} onPress={() => navigation.navigate('SAIndividualAssign', { lead })}>
              <Text style={[staffStyles.actionTxt, { color: colors.bluePrimary }]}>Reassign</Text>
            </TouchableOpacity>
          )}
        </View>
      </SectionCard>

      <SectionCard title="Document Checklist" subtitle="Tap any document to cycle: Pending → Received → Verified">
        {documents.map((doc) => {
          const badge = doc.docStatus === 'verified'
            ? { bg: '#DCFCE7', fg: '#166534', label: 'VERIFIED' }
            : doc.docStatus === 'received'
              ? { bg: '#DBEAFE', fg: '#1D4ED8', label: 'RECEIVED' }
              : { bg: '#FEF3C7', fg: '#B45309', label: 'PENDING' };
          return (
            <TouchableOpacity key={doc.docKey} style={styles.docRow} onPress={() => cycleDocStatus(doc)}>
              <Text style={styles.docLabel}>{doc.docLabel}</Text>
              <View style={[styles.docPill, { backgroundColor: badge.bg }]}>
                <Text style={[styles.docPillTxt, { color: badge.fg }]}>{badge.label}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
        <GradientButton
          title="Request Pending Docs on WhatsApp"
          onPress={requestPendingDocsOnWa}
          leftIcon={<Ionicons name="logo-whatsapp" size={16} color={colors.white} />}
          height={42}
          style={{ marginTop: 10 }}
        />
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
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
          <TouchableOpacity style={staffStyles.chip} onPress={() => applyFollowUpPreset(0, '17:00')}><Text style={staffStyles.chipText}>Today 5 PM</Text></TouchableOpacity>
          <TouchableOpacity style={staffStyles.chip} onPress={() => applyFollowUpPreset(1, '11:00')}><Text style={staffStyles.chipText}>Tomorrow 11 AM</Text></TouchableOpacity>
          <TouchableOpacity style={staffStyles.chip} onPress={() => applyFollowUpPreset(3, '11:00')}><Text style={staffStyles.chipText}>In 3 Days</Text></TouchableOpacity>
        </ScrollView>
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

      <SectionCard
        title={`WhatsApp Shared History (${(detail.whatsappLogs || []).length})`}
        subtitle="Opening WhatsApp logs deep-link launch (OPENED_WHATSAPP) — not verified delivery."
      >
        {(detail.whatsappLogs || []).length === 0 ? (
          <Text style={styles.meta}>No WhatsApp messages shared yet.</Text>
        ) : (
          (detail.whatsappLogs || []).map((w) => (
            <View key={`wa-${w.id}`} style={styles.histRow}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[styles.histTxt, { color: '#065F46' }]}>
                  ✓ {w.template_name || 'Custom Message'}{w.template_version ? ` (v${w.template_version})` : ''}
                </Text>
                <Text style={styles.sub}>{w.launch_status || 'OPENED_WHATSAPP'}</Text>
              </View>
              <Text style={styles.waSnap}>{w.message_snapshot}</Text>
              <Text style={styles.sub}>
                {isSuperAdmin && w.admin_name ? `Sent by ${w.admin_name} · ` : ''}{formatIST(w.launched_at)}
              </Text>
            </View>
          ))
        )}
      </SectionCard>

      <Modal visible={Boolean(outcomeModal)} transparent animationType="slide" onRequestClose={() => setOutcomeModal(null)}>
        <KeyboardAvoidingView style={staffStyles.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView style={staffStyles.modalSheet} keyboardShouldPersistTaps="handled">
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>Record Call Outcome</Text>
              <TouchableOpacity onPress={() => setOutcomeModal(null)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {CALL_OUTCOMES.map((o) => (
                <TouchableOpacity key={o} style={[staffStyles.chip, outcome === o && staffStyles.chipActive]} onPress={() => setOutcome(o)}>
                  <Text style={[staffStyles.chipText, outcome === o && staffStyles.chipTextActive]}>{o.replace(/_/g, ' ')}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={[staffStyles.input, staffStyles.textarea, { marginTop: 8 }]} multiline value={outcomeNotes} onChangeText={setOutcomeNotes} placeholder="Call notes…" />
            <GradientButton title="Save Call Outcome" onPress={submitOutcome} height={46} style={{ marginTop: 12, marginBottom: 14 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={waOpen} transparent animationType="slide" onRequestClose={() => setWaOpen(false)}>
        <KeyboardAvoidingView style={staffStyles.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView style={staffStyles.modalSheet} keyboardShouldPersistTaps="handled">
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>Send WhatsApp</Text>
              <TouchableOpacity onPress={() => setWaOpen(false)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <Text style={staffStyles.disclaimer}>Opening WhatsApp logs launch activity only — not delivery or read status.</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
              {templates.map((t) => (
                <TouchableOpacity key={t.id} style={[staffStyles.chip, selectedTpl?.id === t.id && staffStyles.chipActive]} onPress={() => pickTpl(t)}>
                  <Text style={[staffStyles.chipText, selectedTpl?.id === t.id && staffStyles.chipTextActive]}>{t.template_name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput style={[staffStyles.input, { height: 120, paddingTop: 10, textAlignVertical: 'top' }]} multiline value={waMessage} onChangeText={setWaMessage} />
            <GradientButton title="Open WhatsApp" onPress={sendWa} height={46} style={{ marginTop: 12, marginBottom: 14 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
        <KeyboardAvoidingView style={staffStyles.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView style={staffStyles.modalSheet} keyboardShouldPersistTaps="handled">
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>Edit Lead Requirements</Text>
              <TouchableOpacity onPress={() => setEditOpen(false)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <Text style={staffStyles.label}>Loan Type</Text>
            <TextInput style={staffStyles.input} value={edLoanType} onChangeText={setEdLoanType} placeholder="Home Loan / Business Loan…" />
            <Text style={staffStyles.label}>Loan Amount (₹)</Text>
            <TextInput style={staffStyles.input} keyboardType="numeric" value={edLoanAmount} onChangeText={setEdLoanAmount} placeholder="1500000" />
            <View style={staffStyles.row}>
              <View style={{ flex: 1 }}>
                <Text style={staffStyles.label}>City</Text>
                <TextInput style={staffStyles.input} value={edCity} onChangeText={setEdCity} placeholder="City" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={staffStyles.label}>Employment Type</Text>
                <TextInput style={staffStyles.input} value={edEmpType} onChangeText={setEdEmpType} placeholder="Salaried / Business" />
              </View>
            </View>
            <Text style={staffStyles.label}>Company Name</Text>
            <TextInput style={staffStyles.input} value={edCompany} onChangeText={setEdCompany} placeholder="Company" />
            <Text style={staffStyles.label}>Alternate Mobile</Text>
            <TextInput style={staffStyles.input} keyboardType="phone-pad" value={edAltPhone} onChangeText={setEdAltPhone} placeholder="10-digit alternate number" />
            <GradientButton title="Save Details" onPress={saveEditDetails} height={46} style={{ marginTop: 12, marginBottom: 14 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      <LoadingOverlay visible={Boolean(savingText)} text={savingText || 'Updating…'} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  rem: { fontSize: 12.5, color: colors.navy, marginTop: 6, backgroundColor: '#F8FAFC', padding: 8, borderRadius: radii.sm },
  histRow: { paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  histTxt: { fontSize: 12.5, fontWeight: '700', color: colors.navy },
  sub: { fontSize: 10.5, color: colors.textMuted, marginTop: 1 },
  waBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#D1FAE5',
    alignSelf: 'flex-start',
  },
  waBadgeTxt: { fontSize: 11.5, fontWeight: '800', color: '#065F46' },
  waSnap: { fontSize: 12, color: colors.textSecondary, marginTop: 4, backgroundColor: '#F8FAFC', padding: 8, borderRadius: radii.sm },
  docRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  docLabel: { fontSize: 12.5, fontWeight: '700', color: colors.navy, flex: 1, paddingRight: 8 },
  docPill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  docPillTxt: { fontSize: 10, fontWeight: '800' },
  cbBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, padding: 10, borderRadius: radii.md, backgroundColor: '#FFE4E6', borderWidth: 1, borderColor: '#FECDD3' },
  cbTitle: { fontSize: 12, fontWeight: '800', color: '#9F1239' },
  cbNote: { fontSize: 11.5, color: '#881337', marginTop: 2 },
  callBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, marginTop: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#DBEAFE' },
  callBadgeTxt: { fontSize: 11, fontWeight: '800', color: '#1D4ED8' },
  notCalledBadge: { alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: '#F1F5F9' },
  notCalledTxt: { fontSize: 11, fontWeight: '700', color: '#64748B' },
});

