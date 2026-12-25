import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import { LoadingOverlay } from '../../components/AnimatedLoader';
import { useToast } from '../../components/ToastProvider';
import { LoadingState, EmptyState, formatINR, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const STATUS_FILTERS = [
  { key: 'received', label: 'Needs Verification' },
  { key: 'pending', label: 'Pending' },
  { key: 'verified', label: 'Verified' },
  { key: 'all', label: 'All' },
];

export default function SADocumentsScreen({ navigation }) {
  const { token } = useStaffAuth();
  const toast = useToast();
  const [docs, setDocs] = useState([]);
  const [status, setStatus] = useState('received');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingText, setSavingText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffApi.getSuperAdminDocuments(token, { status, search: search.trim() });
      setDocs(res.documents || []);
    } catch (err) {
      Alert.alert('Load Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token, status, search]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const updateStatus = async (doc, nextStatus) => {
    setSavingText(`Marking ${doc.doc_label} as ${nextStatus}…`);
    try {
      await staffApi.updateLeadDocument(token, doc.lead_id, {
        docKey: doc.doc_key,
        docLabel: doc.doc_label,
        docStatus: nextStatus,
      });
      toast.show(`Document marked ${nextStatus}`, 'success');
      await load();
    } catch (err) {
      Alert.alert('Update Error', err.message);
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
          <TouchableOpacity style={styles.refBtn} onPress={load}>
            <Ionicons name="refresh" size={18} color={colors.bluePrimary} />
          </TouchableOpacity>
        }
      />

      <Text style={styles.title}>Document Verification ({docs.length})</Text>
      <Text style={styles.sub}>Review &amp; verify customer KYC/income docs collected by Admins</Text>

      <TextInput
        style={[staffStyles.input, { marginTop: 8 }]}
        placeholder="Search lead ID, customer, or mobile…"
        placeholderTextColor={colors.textPlaceholder}
        value={search}
        onChangeText={setSearch}
      />

      <View style={staffStyles.chipBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
          {STATUS_FILTERS.map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[staffStyles.chip, status === f.key && staffStyles.chipActive]}
              onPress={() => setStatus(f.key)}
            >
              <Text style={[staffStyles.chipText, status === f.key && staffStyles.chipTextActive]}>{f.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading && docs.length === 0 ? (
        <LoadingState text="Loading document queue…" />
      ) : docs.length === 0 ? (
        <EmptyState icon="document-text-outline" title="No matching documents" subtitle="Documents appear here when Admins mark checklist items." />
      ) : (
        docs.map((doc) => {
          const pill = doc.doc_status === 'verified'
            ? { bg: '#DCFCE7', fg: '#166534' }
            : doc.doc_status === 'received'
              ? { bg: '#DBEAFE', fg: '#1D4ED8' }
              : { bg: '#FEF3C7', fg: '#B45309' };
          return (
            <View key={doc.id} style={staffStyles.listCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <TouchableOpacity style={{ flex: 1, paddingRight: 8 }} onPress={() => navigation.navigate('AdminLeadDetails', { leadId: doc.lead_id })}>
                  <Text style={styles.name}>#{doc.lead_id} · {doc.customer_name}</Text>
                  <Text style={styles.meta}>+91 {doc.phone} · {doc.loan_type} · {formatINR(doc.loan_amount)}</Text>
                  <Text style={styles.meta}>Admin: {doc.admin_name || 'Unassigned'}</Text>
                </TouchableOpacity>
                <View style={[styles.pill, { backgroundColor: pill.bg }]}>
                  <Text style={[styles.pillTxt, { color: pill.fg }]}>{String(doc.doc_status || '').toUpperCase()}</Text>
                </View>
              </View>

              <Text style={styles.docTitle}>{doc.doc_label}</Text>
              <Text style={styles.time}>Updated: {formatIST(doc.updated_at)}</Text>

              <View style={[staffStyles.row, { marginTop: 8 }]}>
                {doc.doc_status !== 'verified' && (
                  <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#16A34A' }]} onPress={() => updateStatus(doc, 'verified')}>
                    <Ionicons name="checkmark-circle" size={14} color={colors.white} />
                    <Text style={[staffStyles.actionTxt, { color: colors.white }]}>Verify</Text>
                  </TouchableOpacity>
                )}
                {doc.doc_status !== 'pending' && (
                  <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#FEF3C7' }]} onPress={() => updateStatus(doc, 'pending')}>
                    <Text style={[staffStyles.actionTxt, { color: '#B45309' }]}>Re-Request</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: colors.blueTint }]} onPress={() => navigation.navigate('AdminLeadDetails', { leadId: doc.lead_id })}>
                  <Text style={[staffStyles.actionTxt, { color: colors.bluePrimary }]}>Lead Details</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })
      )}
      <LoadingOverlay visible={Boolean(savingText)} text={savingText || 'Updating…'} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  refBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderLight },
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  name: { fontSize: 14.5, fontWeight: '800', color: colors.navy },
  meta: { fontSize: 11.5, color: colors.textSecondary, marginTop: 1.5 },
  docTitle: { fontSize: 13.5, fontWeight: '800', color: colors.bluePrimary, marginTop: 7 },
  time: { fontSize: 10.5, color: colors.textMuted, marginTop: 2 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillTxt: { fontSize: 10, fontWeight: '800' },
});

