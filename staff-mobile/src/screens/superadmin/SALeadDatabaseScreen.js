import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Modal, Alert, StyleSheet } from 'react-native';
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

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'callback', label: 'Callbacks', isCb: true },
  { key: 'hearted', label: 'Hearted', isHeart: true },
  { key: 'called', label: 'Called' },
  { key: 'not_called', label: 'Not Called' },
  { key: 'wa_sent', label: 'WA Sent', isWa: true },
  { key: 'wa_not_sent', label: 'WA Not Sent', isWa: true },
  { key: 'unassigned', label: 'Unassigned', isAssign: true },
  { key: 'assigned', label: 'Assigned', isAssign: true },
  { key: 'new', label: 'New' },
  { key: 'interested', label: 'Interested' },
  { key: 'follow_up', label: 'Follow-Up' },
  { key: 'converted', label: 'Converted' },
  { key: 'do_not_contact', label: 'DNC' },
];

export default function SALeadDatabaseScreen({ navigation }) {
  const { token } = useStaffAuth();
  const toast = useToast();
  const [leads, setLeads] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0, hasPrev: false, hasNext: false });
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createModal, setCreateModal] = useState(false);
  const [leadModal, setLeadModal] = useState(false);
  const [editingLead, setEditingLead] = useState(null);
  const [fName, setFName] = useState('');
  const [fPhone, setFPhone] = useState('');
  const [fCity, setFCity] = useState('');
  const [fType, setFType] = useState('Home Loan');
  const [fAmt, setFAmt] = useState('');
  const [fRemarks, setFRemarks] = useState('');

  const openAddLead = () => {
    setCreateModal(true);
  };
  const openEditLead = (l) => {
    setEditingLead(l); setFName(l.fullName || ''); setFPhone(l.phone || ''); setFCity(l.city || '');
    setFType(l.loanType || 'General'); setFAmt(l.loanAmount ? String(l.loanAmount) : ''); setFRemarks(l.remarks || '');
    setLeadModal(true);
  };
  const saveLead = async () => {
    try {
      const payload = { fullName: fName, phone: fPhone, city: fCity, loanType: fType, loanAmount: fAmt, remarks: fRemarks };
      if (editingLead) await staffApi.updateLead(token, editingLead.id, payload);
      else await staffApi.createLead(token, payload);
      setLeadModal(false);
      toast.show(editingLead ? 'Lead updated' : 'Lead created', 'success');
      load();
    } catch (err) {
      toast.show(err.message, 'error');
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 50, search: search.trim() };
      if (filter === 'hearted') params.hearted = 'true';
      else if (filter === 'callback') params.callback = 'true';
      else if (filter === 'called') params.callStatus = 'called';
      else if (filter === 'not_called') params.callStatus = 'not_called';
      else if (filter === 'assigned' || filter === 'unassigned') params.assigned = filter;
      else if (filter === 'wa_sent') params.waStatus = 'sent';
      else if (filter === 'wa_not_sent') params.waStatus = 'not_sent';
      else if (filter !== 'all') params.status = filter;
      const res = await staffApi.getLeads(token, params);
      setLeads(res.leads || []);
      if (res.pagination) setPagination(res.pagination);
    } catch (err) {
      Alert.alert('Load Error', err.message);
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

  const toggleSelect = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleHeart = async (lead) => {
    const next = !lead.isHearted;
    setLeads((prev) => prev.map((x) => (x.id === lead.id ? { ...x, isHearted: next } : x)));
    try {
      await staffApi.toggleLeadHeart(token, lead.id, next);
      toast.show(next ? 'Added to Hearted Leads' : 'Removed from Hearted', 'success');
    } catch (err) {
      setLeads((prev) => prev.map((x) => (x.id === lead.id ? { ...x, isHearted: !next } : x)));
      toast.show(err.message, 'error');
    }
  };

  return (
    <ScreenShell hasTabBar>
      <BrandHeader
        rightSlot={
          <View style={staffStyles.row}>
            <TouchableOpacity style={styles.impBtn} onPress={openAddLead}>
              <Ionicons name="add" size={20} color={colors.bluePrimary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.impBtn} onPress={() => navigation.navigate('SAExcelImport')}>
              <Ionicons name="cloud-upload" size={18} color={colors.bluePrimary} />
            </TouchableOpacity>
          </View>
        }
      />

      <Text style={styles.title}>Lead Database ({pagination.total})</Text>
      <TextInput
        style={[staffStyles.input, { marginTop: 8 }]}
        placeholder="Search ID, name, mobile, city…"
        placeholderTextColor={colors.textPlaceholder}
        value={search}
        onChangeText={(t) => { setSearch(t); setPage(1); }}
      />

      <View style={staffStyles.chipBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
          {FILTERS.map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[staffStyles.chip, filter === f.key && staffStyles.chipActive]}
              onPress={() => { setFilter(f.key); setPage(1); }}
            >
              {f.isHeart ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="heart" size={12} color={filter === f.key ? colors.white : '#EF4444'} />
                  <Text style={[staffStyles.chipText, filter === f.key && staffStyles.chipTextActive]}>{f.label}</Text>
                </View>
              ) : (
                <Text style={[staffStyles.chipText, filter === f.key && staffStyles.chipTextActive]}>{f.label}</Text>
              )}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {selected.length > 0 && (
        <View style={styles.selBar}>
          <Text style={{ color: colors.white, fontWeight: '800', fontSize: 12.5 }}>{selected.length} selected</Text>
          <View style={staffStyles.row}>
            <TouchableOpacity style={styles.selBtn} onPress={() => navigation.navigate('SAAssignTab', { selectedLeadIds: selected })}>
              <Text style={{ color: colors.navy, fontWeight: '800', fontSize: 11.5 }}>Bulk Assign</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setSelected([])}>
              <Text style={{ color: '#CBD5E1', fontSize: 11.5, fontWeight: '700' }}>Clear</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {loading && leads.length === 0 ? (
        <LoadingState />
      ) : leads.length === 0 ? (
        <EmptyState title="No leads found" subtitle="Upload Excel/CSV leads or adjust filters." />
      ) : (
        leads.map((lead) => {
          const isSel = selected.includes(lead.id);
          return (
            <View key={lead.id} style={[staffStyles.listCard, isSel && { borderColor: colors.bluePrimary, backgroundColor: '#F0F7FF' }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'flex-start', flex: 1, gap: 8 }} onPress={() => toggleSelect(lead.id)}>
                  <Ionicons name={isSel ? 'checkbox' : 'square-outline'} size={22} color={isSel ? colors.bluePrimary : colors.textMuted} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>#{lead.id} · {lead.fullName}</Text>
                    <Text style={styles.meta}>+91 {lead.phone} · {lead.city || '—'}</Text>
                    <Text style={styles.meta}>{lead.loanType} · {formatINR(lead.loanAmount)}</Text>
                    <Text style={styles.meta}>Admin: {lead.assignedAdminName || 'Unassigned'} · Follow-up: {formatIST(lead.nextFollowUpAt)}</Text>
                    {(lead.callbackRequested || lead.isDirectCustomerEnquiry) && (
                      <View style={styles.cbBadge}>
                        <Ionicons name="phone-portrait" size={12} color="#9F1239" />
                        <Text style={styles.cbBadgeTxt}>
                          {lead.callbackRequested ? `Callback: ${lead.callbackSlot || 'Requested'}` : 'Direct Customer App Enquiry'}
                        </Text>
                      </View>
                    )}
                    {lead.callCount > 0 ? (
                      <View style={styles.callBadge}>
                        <Ionicons name="call" size={12} color="#1D4ED8" />
                        <Text style={styles.callBadgeTxt} numberOfLines={1}>
                          Called · {String(lead.lastCallOutcome || 'DIALLER_OPENED').replace(/_/g, ' ')}
                          {lead.callCount > 1 ? ` (${lead.callCount}x)` : ''} · {formatIST(lead.lastCallAt)}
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
                          {lead.whatsappSentCount > 1 ? ` (${lead.whatsappSentCount}x)` : ''} · {formatIST(lead.lastWhatsAppAt)}
                        </Text>
                      </View>
                    )}
                  </View>
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TouchableOpacity onPress={() => toggleHeart(lead)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Ionicons name={lead.isHearted ? 'heart' : 'heart-outline'} size={22} color={lead.isHearted ? '#EF4444' : '#94A3B8'} />
                  </TouchableOpacity>
                  <StatusPill status={lead.status} />
                </View>
              </View>
              <View style={[staffStyles.row, { marginTop: 8 }]}>
                <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: colors.blueTint }]} onPress={() => navigation.navigate('SAIndividualAssign', { lead })}>
                  <Text style={[staffStyles.actionTxt, { color: colors.bluePrimary }]}>{lead.assignedAdminId ? 'Reassign' : 'Assign'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#EEF2FF' }]} onPress={() => openEditLead(lead)}>
                  <Text style={[staffStyles.actionTxt, { color: '#4338CA' }]}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#F1F5F9' }]} onPress={() => navigation.navigate('AdminLeadDetails', { leadId: lead.id })}>
                  <Text style={[staffStyles.actionTxt, { color: colors.navy }]}>Details</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })
      )}

      {pagination.totalPages > 1 && (
        <View style={styles.pager}>
          <TouchableOpacity disabled={!pagination.hasPrev} style={styles.pgBtn} onPress={() => setPage((p) => Math.max(1, p - 1))}><Text style={styles.pgTxt}>Prev</Text></TouchableOpacity>
          <Text style={styles.meta}>Page {pagination.page} / {pagination.totalPages}</Text>
          <TouchableOpacity disabled={!pagination.hasNext} style={styles.pgBtn} onPress={() => setPage((p) => p + 1)}><Text style={styles.pgTxt}>Next</Text></TouchableOpacity>
        </View>
      )}

      <Modal visible={leadModal} transparent animationType="slide" onRequestClose={() => setLeadModal(false)}>
        <View style={staffStyles.modalBg}>
          <View style={staffStyles.modalSheet}>
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>{editingLead ? `Edit Lead #${editingLead.id}` : 'Add Lead'}</Text>
              <TouchableOpacity onPress={() => setLeadModal(false)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={staffStyles.label}>Customer Name *</Text>
              <TextInput style={staffStyles.input} value={fName} onChangeText={setFName} placeholder="Full name" />
              <Text style={staffStyles.label}>Mobile Number *</Text>
              <TextInput style={staffStyles.input} value={fPhone} onChangeText={setFPhone} keyboardType="phone-pad" placeholder="10-digit mobile" />
              <Text style={staffStyles.label}>City</Text>
              <TextInput style={staffStyles.input} value={fCity} onChangeText={setFCity} placeholder="City" />
              <Text style={staffStyles.label}>Loan Type</Text>
              <TextInput style={staffStyles.input} value={fType} onChangeText={setFType} placeholder="Home Loan / Personal Loan" />
              <Text style={staffStyles.label}>Loan Amount (₹)</Text>
              <TextInput style={staffStyles.input} value={fAmt} onChangeText={setFAmt} keyboardType="numeric" placeholder="2500000" />
              <Text style={staffStyles.label}>Remarks</Text>
              <TextInput style={[staffStyles.input, staffStyles.textarea]} multiline value={fRemarks} onChangeText={setFRemarks} placeholder="Notes…" />
            </ScrollView>
            <GradientButton title={editingLead ? 'Save Lead' : 'Create Lead'} onPress={saveLead} height={46} style={{ marginTop: 10 }} />
          </View>
        </View>
      </Modal>
      <CreateLeadModal
        visible={createModal}
        onClose={() => setCreateModal(false)}
        onCreated={() => {
          setPage(1);
          load();
        }}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  impBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderLight },
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  name: { fontSize: 14.5, fontWeight: '800', color: colors.navy },
  meta: { fontSize: 11.5, color: colors.textSecondary, marginTop: 1.5 },
  selBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.navy, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.md, marginBottom: 8 },
  selBtn: { backgroundColor: colors.white, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radii.sm },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  pgBtn: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 7, borderRadius: radii.sm },
  pgTxt: { fontSize: 12, fontWeight: '700', color: colors.navy },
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
  waBadgeTxt: { fontSize: 11, fontWeight: '800', color: '#065F46', maxWidth: 240 },
  cbBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, marginTop: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#FFE4E6' },
  cbBadgeTxt: { fontSize: 10.5, fontWeight: '800', color: '#9F1239' },
  callBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, marginTop: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: '#DBEAFE' },
  callBadgeTxt: { fontSize: 10.5, fontWeight: '800', color: '#1D4ED8', maxWidth: 245 },
  notCalledBadge: { alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: 999, backgroundColor: '#F1F5F9' },
  notCalledTxt: { fontSize: 10.5, fontWeight: '700', color: '#64748B' },
});

