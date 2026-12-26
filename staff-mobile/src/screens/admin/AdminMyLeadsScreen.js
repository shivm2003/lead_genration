import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Modal, Alert, Linking, AppState, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import CreateLeadModal from '../../components/CreateLeadModal';
import { useToast } from '../../components/ToastProvider';
import { StatusPill, LoadingState, EmptyState, formatINR, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const STATUS_FILTERS = ['all', 'callbacks', 'hearted', 'called', 'not_called', 'wa_sent', 'wa_not_sent', 'new', 'pending', 'interested', 'follow_up', 'not_interested', 'converted', 'invalid', 'do_not_contact'];
const CALL_OUTCOMES = [
  'CONNECTED', 'NOT_ANSWERED', 'BUSY', 'SWITCHED_OFF',
  'INVALID_NUMBER', 'CALL_BACK_REQUIRED', 'CUSTOMER_INTERESTED', 'CUSTOMER_NOT_INTERESTED',
];

export default function AdminMyLeadsScreen({ navigation }) {
  const { token } = useStaffAuth();
  const toast = useToast();
  const [leads, setLeads] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0, hasPrev: false, hasNext: false });
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Calling flow state (prevents duplicate taps + prompts outcome on return from dialler)
  const callingLockRef = useRef(false);
  const pendingCallRef = useRef(null);
  const [outcomeModal, setOutcomeModal] = useState(null);
  const [outcome, setOutcome] = useState('CONNECTED');
  const [outcomeNotes, setOutcomeNotes] = useState('');

  // WhatsApp modal state
  const [waLead, setWaLead] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [selectedTpl, setSelectedTpl] = useState(null);
  const [waMessage, setWaMessage] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [offlineCached, setOfflineCached] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 50, search: search.trim() };
      if (filter === 'callbacks') params.callback = 'true';
      else if (filter === 'hearted') params.hearted = 'true';
      else if (filter === 'called') params.callStatus = 'called';
      else if (filter === 'not_called') params.callStatus = 'not_called';
      else if (filter === 'wa_sent') params.waStatus = 'sent';
      else if (filter === 'wa_not_sent') params.waStatus = 'not_sent';
      else if (filter !== 'all') params.status = filter;
      const res = await staffApi.getLeads(token, params);
      const rows = res.leads || [];
      setLeads(rows);
      setOfflineCached(false);
      if (res.pagination) setPagination(res.pagination);
      if (page === 1 && filter === 'all' && !search.trim()) {
        const cachePath = `${FileSystem.cacheDirectory}admin_leads_cache.json`;
        FileSystem.writeAsStringAsync(cachePath, JSON.stringify(rows)).catch(() => {});
      }
    } catch (err) {
      const cachePath = `${FileSystem.cacheDirectory}admin_leads_cache.json`;
      const cached = await FileSystem.readAsStringAsync(cachePath).catch(() => null);
      if (cached) {
        setLeads(JSON.parse(cached));
        setOfflineCached(true);
      } else {
        Alert.alert('Load Error', err.message);
      }
    } finally {
      setLoading(false);
    }
  }, [token, page, filter, search]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Prompt outcome when returning from native phone dialler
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

  const handleCall = async (lead) => {
    if (lead.doNotContact) {
      Alert.alert('Blocked', 'This customer is marked Do Not Contact.');
      return;
    }
    if (callingLockRef.current) return;
    callingLockRef.current = true;
    try {
      const idempKey = `${lead.id}-${Math.floor(Date.now() / 5000)}`;
      const res = await staffApi.initiateCall(token, lead.id, idempKey);
      const cs = res.leadCallSummary || {};
      setLeads((prev) => prev.map((x) => (
        x.id === lead.id
          ? { ...x, callCount: cs.callCount ?? (Number(x.callCount || 0) + 1), lastCallOutcome: cs.lastCallOutcome || x.lastCallOutcome || 'DIALLER_OPENED' }
          : x
      )));
      pendingCallRef.current = { callEventId: res.callEventId, lead };
      await Linking.openURL(res.dialUrl);
    } catch (err) {
      pendingCallRef.current = null;
      Alert.alert('Call Failed', err.message);
    } finally {
      setTimeout(() => { callingLockRef.current = false; }, 1200);
    }
  };

  const submitOutcome = async () => {
    if (!outcomeModal) return;
    try {
      const res = await staffApi.recordCallOutcome(token, outcomeModal.callEventId, { outcome, notes: outcomeNotes });
      const cs = res.leadCallSummary || {};
      const lid = outcomeModal.lead?.id;
      if (lid) {
        setLeads((prev) => prev.map((x) => (
          x.id === lid
            ? { ...x, callCount: cs.callCount ?? Math.max(1, Number(x.callCount || 0)), lastCallOutcome: cs.lastCallOutcome || outcome }
            : x
        )));
      }
      setOutcomeModal(null);
      toast.show('Call outcome saved', 'success');
      load();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const toggleHeart = async (lead) => {
    const next = !lead.isHearted;
    setLeads((prev) => prev.map((x) => (x.id === lead.id ? { ...x, isHearted: next } : x)));
    try {
      await staffApi.toggleLeadHeart(token, lead.id, next);
      toast.show(next ? 'Added to Hearted Leads' : 'Removed from Hearted', 'success');
    } catch (err) {
      setLeads((prev) => prev.map((x) => (x.id === lead.id ? { ...x, isHearted: !next } : x)));
      Alert.alert('Error', err.message);
    }
  };

  const openWhatsApp = async (lead) => {
    if (lead.doNotContact) {
      Alert.alert('Blocked', 'This customer is marked Do Not Contact.');
      return;
    }
    setWaLead(lead);
    setSelectedTpl(null);
    setWaMessage(`Hello ${lead.fullName}, greetings from Loan Solutions!`);
    try {
      const res = await staffApi.getWhatsAppTemplates(token);
      setTemplates(res.templates || []);
    } catch {
      setTemplates([]);
    }
  };

  const pickTemplate = async (tpl) => {
    if (!waLead) return;
    setSelectedTpl(tpl);
    try {
      const res = await staffApi.prepareWhatsAppMessage(token, waLead.id, tpl.id);
      setWaMessage(res.message);
    } catch (err) {
      Alert.alert('Template Error', err.message);
    }
  };

  const sendWhatsApp = async () => {
    if (!waLead || !waMessage.trim()) return;
    try {
      const res = await staffApi.logWhatsAppActivity(token, {
        leadId: waLead.id,
        templateId: selectedTpl?.id || null,
        templateVersion: selectedTpl?.version || null,
        message: waMessage.trim(),
      });
      const sentLeadId = waLead.id;
      const s = res.leadSummary || {};
      setLeads((prev) =>
        prev.map((item) =>
          item.id === sentLeadId
            ? {
                ...item,
                lastWhatsAppAt: s.lastWhatsAppAt || new Date().toISOString(),
                lastWhatsAppTemplateId: s.lastWhatsAppTemplateId ?? (selectedTpl?.id || null),
                lastWhatsAppTemplateName: s.lastWhatsAppTemplateName || selectedTpl?.template_name || 'Custom Message',
                whatsappSentCount: s.whatsappSentCount ?? (Number(item.whatsappSentCount || 0) + 1),
              }
            : item
        )
      );
      setWaLead(null);
      toast.show('Marked as WhatsApp Sent', 'success');
      await Linking.openURL(res.waUrl);
    } catch (err) {
      Alert.alert('WhatsApp Error', err.message);
    }
  };

  return (
    <ScreenShell hasTabBar>
      <BrandHeader
        rightSlot={
          <View style={staffStyles.row}>
            <TouchableOpacity style={styles.refBtn} onPress={() => navigation.navigate('AdminCallQueue')}>
              <Ionicons name="flash" size={18} color={colors.bluePrimary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.refBtn} onPress={() => setCreateOpen(true)}>
              <Ionicons name="add" size={20} color={colors.bluePrimary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.refBtn} onPress={load}>
              <Ionicons name="refresh" size={18} color={colors.bluePrimary} />
            </TouchableOpacity>
          </View>
        }
      />

      <Text style={styles.title}>My Assigned Leads ({pagination.total})</Text>
      {offlineCached ? <Text style={styles.offlineBanner}>Showing cached leads (offline mode)</Text> : null}
      <TextInput
        style={[staffStyles.input, { marginTop: 8 }]}
        placeholder="Search name, mobile or city…"
        placeholderTextColor={colors.textPlaceholder}
        value={search}
        onChangeText={(t) => { setSearch(t); setPage(1); }}
      />

      <View style={staffStyles.chipBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
          {STATUS_FILTERS.map((s) => (
            <TouchableOpacity key={s} style={[staffStyles.chip, filter === s && staffStyles.chipActive]} onPress={() => { setFilter(s); setPage(1); }}>
              {s === 'hearted' ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="heart" size={12} color={filter === s ? colors.white : '#EF4444'} />
                  <Text style={[staffStyles.chipText, filter === s && staffStyles.chipTextActive]}>HEARTED</Text>
                </View>
              ) : (
                <Text style={[staffStyles.chipText, filter === s && staffStyles.chipTextActive]}>{s.replace(/_/g, ' ').toUpperCase()}</Text>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading && leads.length === 0 ? (
        <LoadingState />
      ) : leads.length === 0 ? (
        <EmptyState icon="people-outline" title="No assigned leads" subtitle="Super Admin will assign calling leads to your queue." />
      ) : leads.map((lead) => (
        <View key={lead.id} style={staffStyles.listCard}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.name}>{lead.fullName}</Text>
              <Text style={styles.meta}>+91 {lead.phone} · {lead.city || '—'}</Text>
              <Text style={styles.meta}>{lead.loanType} · {formatINR(lead.loanAmount)}</Text>
              {lead.nextFollowUpAt && <Text style={styles.fu}>Follow-up: {formatIST(lead.nextFollowUpAt)}</Text>}
              {(lead.callbackRequested || lead.isDirectCustomerEnquiry) && (
                <View style={styles.cbBadge}>
                  <Ionicons name="phone-portrait" size={12} color="#9F1239" />
                  <Text style={styles.cbBadgeTxt}>
                    {lead.callbackRequested ? `Callback: ${lead.callbackSlot || 'Requested'}` : 'Direct Customer Enquiry'}
                  </Text>
                </View>
              )}
              {lead.callCount > 0 ? (
                <View style={styles.callBadge}>
                  <Ionicons name="call" size={12} color="#1D4ED8" />
                  <Text style={styles.callBadgeTxt} numberOfLines={1}>
                    Called · {String(lead.lastCallOutcome || 'DIALLER_OPENED').replace(/_/g, ' ')}
                    {lead.callCount > 1 ? ` (${lead.callCount}x)` : ''}
                  </Text>
                </View>
              ) : (
                <View style={styles.notCalledBadge}>
                  <Text style={styles.notCalledTxt}>Not Called</Text>
                </View>
              )}
              {lead.whatsappSentCount > 0 && (
                <View style={styles.waBadge}>
                  <Ionicons name="checkmark-circle" size={13} color="#065F46" />
                  <Text style={styles.waBadgeTxt} numberOfLines={1}>
                    WA Sent · {lead.lastWhatsAppTemplateName || 'Custom Message'}
                    {lead.whatsappSentCount > 1 ? ` (${lead.whatsappSentCount}x)` : ''}
                  </Text>
                </View>
              )}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity onPress={() => toggleHeart(lead)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name={lead.isHearted ? 'heart' : 'heart-outline'} size={22} color={lead.isHearted ? '#EF4444' : '#94A3B8'} />
              </TouchableOpacity>
              <StatusPill status={lead.status} />
            </View>
          </View>

          <View style={[staffStyles.row, { marginTop: 10 }]}>
            <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: colors.navy }]} onPress={() => handleCall(lead)}>
              <Ionicons name="call" size={14} color={colors.white} />
              <Text style={[staffStyles.actionTxt, { color: colors.white }]}>Call</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#12B76A' }]} onPress={() => openWhatsApp(lead)}>
              <Ionicons name="logo-whatsapp" size={14} color={colors.white} />
              <Text style={[staffStyles.actionTxt, { color: colors.white }]}>WhatsApp</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: colors.blueTint }]} onPress={() => navigation.navigate('AdminLeadDetails', { leadId: lead.id })}>
              <Text style={[staffStyles.actionTxt, { color: colors.bluePrimary }]}>Details</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}

      {pagination.totalPages > 1 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 }}>
          <TouchableOpacity
            disabled={!pagination.hasPrev}
            style={[staffStyles.chip, !pagination.hasPrev && { opacity: 0.4 }]}
            onPress={() => setPage((p) => Math.max(1, p - 1))}
          >
            <Text style={staffStyles.chipText}>Prev</Text>
          </TouchableOpacity>
          <Text style={styles.meta}>Page {pagination.page} / {pagination.totalPages}</Text>
          <TouchableOpacity
            disabled={!pagination.hasNext}
            style={[staffStyles.chip, !pagination.hasNext && { opacity: 0.4 }]}
            onPress={() => setPage((p) => p + 1)}
          >
            <Text style={staffStyles.chipText}>Next</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Post-call Outcome Modal */}
      <Modal visible={Boolean(outcomeModal)} transparent animationType="slide" onRequestClose={() => setOutcomeModal(null)}>
        <KeyboardAvoidingView style={staffStyles.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView style={staffStyles.modalSheet} keyboardShouldPersistTaps="handled">
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>Record Call Outcome</Text>
              <TouchableOpacity onPress={() => setOutcomeModal(null)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <Text style={styles.meta}>Customer: {outcomeModal?.lead?.fullName}</Text>
            <Text style={staffStyles.label}>Select Outcome (Admin-entered)</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {CALL_OUTCOMES.map((o) => (
                <TouchableOpacity key={o} style={[staffStyles.chip, outcome === o && staffStyles.chipActive]} onPress={() => setOutcome(o)}>
                  <Text style={[staffStyles.chipText, outcome === o && staffStyles.chipTextActive]}>{o.replace(/_/g, ' ')}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={staffStyles.label}>Notes</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 6 }}>
              {['Asked to call after salary', 'Comparing rates', 'Docs pending on WA', 'Ringing / no response'].map((r) => (
                <TouchableOpacity key={r} style={staffStyles.chip} onPress={() => setOutcomeNotes(r)}>
                  <Text style={staffStyles.chipText}>{r}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput style={[staffStyles.input, staffStyles.textarea]} multiline value={outcomeNotes} onChangeText={setOutcomeNotes} placeholder="Enter summary of call…" />
            <GradientButton title="Save Call Outcome" onPress={submitOutcome} height={46} style={{ marginTop: 12, marginBottom: 14 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      {/* WhatsApp Template Modal */}
      <Modal visible={Boolean(waLead)} transparent animationType="slide" onRequestClose={() => setWaLead(null)}>
        <KeyboardAvoidingView style={staffStyles.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView style={staffStyles.modalSheet} keyboardShouldPersistTaps="handled">
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>Send WhatsApp</Text>
              <TouchableOpacity onPress={() => setWaLead(null)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <Text style={staffStyles.disclaimer}>Opening WhatsApp logs launch activity only — not message delivery or read status.</Text>
            <Text style={staffStyles.label}>Active Templates</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
              {templates.map((t) => (
                <TouchableOpacity key={t.id} style={[staffStyles.chip, selectedTpl?.id === t.id && staffStyles.chipActive]} onPress={() => pickTemplate(t)}>
                  <Text style={[staffStyles.chipText, selectedTpl?.id === t.id && staffStyles.chipTextActive]}>{t.template_name}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <Text style={staffStyles.label}>Message Preview (editable)</Text>
            <TextInput style={[staffStyles.input, { height: 120, paddingTop: 10, textAlignVertical: 'top' }]} multiline value={waMessage} onChangeText={setWaMessage} />
            <GradientButton title="Open WhatsApp" onPress={sendWhatsApp} height={46} style={{ marginTop: 12, marginBottom: 14 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      <CreateLeadModal
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setPage(1);
          load();
        }}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  refBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderLight },
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  offlineBanner: { fontSize: 11.5, fontWeight: '800', color: '#B45309', backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radii.sm, marginTop: 4 },
  name: { fontSize: 15, fontWeight: '800', color: colors.navy },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 1.5 },
  fu: { fontSize: 11, fontWeight: '700', color: '#6D28D9', marginTop: 3 },
  waBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#D1FAE5',
  },
  waBadgeTxt: { fontSize: 11, fontWeight: '800', color: '#065F46', maxWidth: 230 },
  cbBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, marginTop: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#FFE4E6' },
  cbBadgeTxt: { fontSize: 10.5, fontWeight: '800', color: '#9F1239' },
  callBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, marginTop: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#DBEAFE' },
  callBadgeTxt: { fontSize: 10.5, fontWeight: '800', color: '#1D4ED8', maxWidth: 230 },
  notCalledBadge: { alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: 999, backgroundColor: '#F1F5F9' },
  notCalledTxt: { fontSize: 10.5, fontWeight: '700', color: '#64748B' },
});

