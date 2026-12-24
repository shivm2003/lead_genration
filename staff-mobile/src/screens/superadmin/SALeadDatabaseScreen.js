import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import { StatusPill, LoadingState, EmptyState, formatINR, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const FILTERS = [
  { key: 'all', label: 'All' },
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
  const [leads, setLeads] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0, hasPrev: false, hasNext: false });
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 50, search: search.trim() };
      if (filter === 'assigned' || filter === 'unassigned') params.assigned = filter;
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

  const toggleSelect = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <ScreenShell hasTabBar>
      <BrandHeader
        rightSlot={
          <TouchableOpacity style={styles.impBtn} onPress={() => navigation.navigate('SAExcelImport')}>
            <Ionicons name="cloud-upload" size={18} color={colors.bluePrimary} />
          </TouchableOpacity>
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
              <Text style={[staffStyles.chipText, filter === f.key && staffStyles.chipTextActive]}>{f.label}</Text>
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
                  </View>
                </TouchableOpacity>
                <StatusPill status={lead.status} />
              </View>
              <View style={[staffStyles.row, { marginTop: 8 }]}>
                <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: colors.blueTint }]} onPress={() => navigation.navigate('SAIndividualAssign', { lead })}>
                  <Text style={[staffStyles.actionTxt, { color: colors.bluePrimary }]}>{lead.assignedAdminId ? 'Reassign' : 'Assign'}</Text>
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
});

