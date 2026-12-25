import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import { LoadingState, EmptyState, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi, API_BASE_URL } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

export default function SAWhatsAppActivityScreen({ navigation }) {
  const { token } = useStaffAuth();
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [admins, setAdmins] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [adminId, setAdminId] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const loadMeta = useCallback(async () => {
    try {
      const [aRes, tRes] = await Promise.all([
        staffApi.getAdmins(token).catch(() => ({ admins: [] })),
        staffApi.getWhatsAppTemplates(token).catch(() => ({ templates: [] })),
      ]);
      setAdmins(aRes.admins || []);
      setTemplates(tRes.templates || []);
    } catch {
      // ignore meta errors
    }
  }, [token]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffApi.getSuperAdminWhatsAppLogs(token, {
        page,
        pageSize: 50,
        search: search.trim(),
        adminId,
        templateId,
        dateFrom,
        dateTo,
      });
      setLogs(res.logs || []);
      if (res.pagination) setPagination(res.pagination);
    } catch (err) {
      Alert.alert('Load Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token, page, search, adminId, templateId, dateFrom, dateTo]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (adminId) qs.set('adminId', adminId);
      if (templateId) qs.set('templateId', templateId);
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);
      const path = `${FileSystem.cacheDirectory}whatsapp-activity-${Date.now()}.csv`;
      const dl = await FileSystem.downloadAsync(
        `${API_BASE_URL}/api/staff/superadmin/whatsapp-logs/export.csv?${qs.toString()}`,
        path,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(dl.uri, {
          mimeType: 'text/csv',
          dialogTitle: 'Export WhatsApp Activity (CSV)',
        });
      } else {
        Alert.alert('Saved', `Downloaded to ${dl.uri}`);
      }
    } catch (err) {
      Alert.alert('Export Error', err.message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScreenShell>
      <BrandHeader
        showBack
        onBack={() => navigation.goBack()}
        rightSlot={
          <View style={staffStyles.row}>
            <TouchableOpacity style={styles.expBtn} onPress={exportCsv} disabled={exporting}>
              <Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>CSV</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.refBtn} onPress={load}>
              <Ionicons name="refresh" size={18} color={colors.bluePrimary} />
            </TouchableOpacity>
          </View>
        }
      />

      <Text style={styles.title}>WhatsApp Activity ({pagination.total})</Text>
      <Text style={staffStyles.disclaimer}>
        Shows which lead received which WhatsApp template, sent by whom, and when (OPENED_WHATSAPP deep-link launch; not verified delivery).
      </Text>

      <TextInput
        style={[staffStyles.input, { marginBottom: 6 }]}
        placeholder="Search lead ID, customer, mobile or template…"
        placeholderTextColor={colors.textPlaceholder}
        value={search}
        onChangeText={(t) => { setSearch(t); setPage(1); }}
      />

      <View style={[staffStyles.row, { marginBottom: 6 }]}>
        <TextInput
          style={[staffStyles.input, { flex: 1, height: 38 }]}
          value={dateFrom}
          onChangeText={(t) => { setDateFrom(t); setPage(1); }}
          placeholder="From YYYY-MM-DD"
        />
        <TextInput
          style={[staffStyles.input, { flex: 1, height: 38 }]}
          value={dateTo}
          onChangeText={(t) => { setDateTo(t); setPage(1); }}
          placeholder="To YYYY-MM-DD"
        />
      </View>

      <View style={staffStyles.chipBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
          <TouchableOpacity style={[staffStyles.chip, !adminId && staffStyles.chipActive]} onPress={() => { setAdminId(''); setPage(1); }}>
            <Text style={[staffStyles.chipText, !adminId && staffStyles.chipTextActive]}>All Admins</Text>
          </TouchableOpacity>
          {admins.map((a) => (
            <TouchableOpacity key={a.id} style={[staffStyles.chip, adminId === String(a.id) && staffStyles.chipActive]} onPress={() => { setAdminId(String(a.id)); setPage(1); }}>
              <Text style={[staffStyles.chipText, adminId === String(a.id) && staffStyles.chipTextActive]}>{a.fullName}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <View style={staffStyles.chipBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
          <TouchableOpacity style={[staffStyles.chip, !templateId && staffStyles.chipActive]} onPress={() => { setTemplateId(''); setPage(1); }}>
            <Text style={[staffStyles.chipText, !templateId && staffStyles.chipTextActive]}>All Templates</Text>
          </TouchableOpacity>
          {templates.map((t) => (
            <TouchableOpacity key={t.id} style={[staffStyles.chip, templateId === String(t.id) && staffStyles.chipActive]} onPress={() => { setTemplateId(String(t.id)); setPage(1); }}>
              <Text style={[staffStyles.chipText, templateId === String(t.id) && staffStyles.chipTextActive]}>{t.template_name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading && logs.length === 0 ? (
        <LoadingState />
      ) : logs.length === 0 ? (
        <EmptyState icon="logo-whatsapp" title="No WhatsApp activity" subtitle="Logs appear here when an admin or Super Admin opens WhatsApp for a lead." />
      ) : (
        logs.map((log) => {
          const isExpanded = expandedId === log.id;
          return (
            <View key={log.id} style={staffStyles.listCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <TouchableOpacity style={{ flex: 1, paddingRight: 8 }} onPress={() => navigation.navigate('AdminLeadDetails', { leadId: log.lead_id })}>
                  <Text style={styles.name}>#{log.lead_id} · {log.customer_name}</Text>
                  <Text style={styles.meta}>+91 {log.phone} · {log.loan_type || 'General'}</Text>
                </TouchableOpacity>
                <View style={styles.tplChip}>
                  <Ionicons name="logo-whatsapp" size={12} color="#065F46" />
                  <Text style={styles.tplChipTxt} numberOfLines={1}>
                    {log.template_name || 'Custom Message'}{log.template_version ? ` v${log.template_version}` : ''}
                  </Text>
                </View>
              </View>

              <Text style={styles.meta}>
                Sent by: <Text style={{ fontWeight: '800', color: colors.navy }}>{log.admin_name}</Text> · {formatIST(log.launched_at)}
              </Text>

              <TouchableOpacity
                style={styles.snapBox}
                activeOpacity={0.8}
                onPress={() => setExpandedId(isExpanded ? null : log.id)}
              >
                <Text style={styles.snapTxt} numberOfLines={isExpanded ? undefined : 2}>
                  {log.message_snapshot}
                </Text>
                <Text style={styles.expandHint}>{isExpanded ? 'Tap to collapse' : 'Tap to view full message'}</Text>
              </TouchableOpacity>
            </View>
          );
        })
      )}

      {pagination.totalPages > 1 && (
        <View style={styles.pager}>
          <TouchableOpacity
            disabled={pagination.page <= 1}
            style={[styles.pgBtn, pagination.page <= 1 && { opacity: 0.4 }]}
            onPress={() => setPage((p) => Math.max(1, p - 1))}
          >
            <Text style={styles.pgTxt}>Prev</Text>
          </TouchableOpacity>
          <Text style={styles.meta}>Page {pagination.page} / {pagination.totalPages}</Text>
          <TouchableOpacity
            disabled={pagination.page >= pagination.totalPages}
            style={[styles.pgBtn, pagination.page >= pagination.totalPages && { opacity: 0.4 }]}
            onPress={() => setPage((p) => p + 1)}
          >
            <Text style={styles.pgTxt}>Next</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  expBtn: { backgroundColor: colors.navy, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.sm },
  refBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderLight },
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4, marginBottom: 4 },
  name: { fontSize: 14.5, fontWeight: '800', color: colors.navy },
  meta: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
  tplChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#D1FAE5', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, maxWidth: 165 },
  tplChipTxt: { fontSize: 10.5, fontWeight: '800', color: '#065F46' },
  snapBox: { marginTop: 7, backgroundColor: '#F8FAFC', padding: 8, borderRadius: radii.sm, borderWidth: 1, borderColor: colors.borderLight },
  snapTxt: { fontSize: 12, color: colors.navy, lineHeight: 17 },
  expandHint: { fontSize: 10, fontWeight: '700', color: colors.bluePrimary, marginTop: 4 },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  pgBtn: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 7, borderRadius: radii.sm },
  pgTxt: { fontSize: 12, fontWeight: '700', color: colors.navy },
});

