import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  Alert,
  Linking,
  ActivityIndicator,
  StyleSheet,
  Switch,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { useAuth } from '../../services/authContext';
import { api } from '../../services/api';
import { scheduleCallingFollowUpNotification } from '../../services/localNotifications';
import { colors } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

const STATUS_OPTIONS = [
  { key: 'new', label: 'New', bg: '#EFF6FF', fg: '#1D4ED8' },
  { key: 'no_answer', label: 'No Answer', bg: '#F1F5F9', fg: '#475569' },
  { key: 'follow_up', label: 'Following', bg: '#F5F3FF', fg: '#6D28D9' },
  { key: 'lead', label: 'Lead', bg: '#DCFCE7', fg: '#166534' },
  { key: 'rejected', label: 'Rejected', bg: '#FEE2E2', fg: '#B91C1C' },
  { key: 'not_interested', label: 'Not Interested', bg: '#F1F5F9', fg: '#64748B' },
];

const STATUS_MAP = Object.fromEntries(STATUS_OPTIONS.map((s) => [s.key, s]));

const LOAN_TYPES = [
  'General',
  'Home Loan',
  'Loan Against Property',
  'Personal Loan',
  'Business Loan',
  'Vehicle Loan',
  'Education Loan',
  'Gold Loan',
];

const QUICK_REMARKS = [
  'Ringing / no answer',
  'Call back later',
  'Interested — send details',
  'Not eligible / low CIBIL',
  'Wrong number',
];

const FILTER_TABS = [
  { key: 'all', label: 'All' },
  { key: 'due', label: 'Due Now', isDanger: true },
  { key: 'new', label: 'New' },
  { key: 'follow_up', label: 'Following' },
  { key: 'no_answer', label: 'No Answer' },
  { key: 'lead', label: 'Leads' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'not_interested', label: 'Not Int.' },
];

function formatIST(val) {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return `${new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(d)} IST`;
}

function toIstInputString(dateObj) {
  if (!dateObj || Number.isNaN(dateObj.getTime())) return '';
  const datePart = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(dateObj);
  const timePart = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  }).format(dateObj);
  return `${datePart} ${timePart}`;
}

function parseIstInputToIso(str) {
  const match = String(str || '').trim().match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})$/);
  if (!match) return null;
  const parsed = new Date(`${match[1]}T${match[2]}:00+05:30`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function computePresetDate(code) {
  const now = new Date();
  if (code === '2h') return new Date(now.getTime() + 2 * 60 * 60 * 1000);
  if (code === 'tmrw') {
    const istDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
    const [y, m, d] = istDate.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + 1, 5, 30, 0, 0));
  }
  if (code === '7d') return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  return null;
}

export default function AdminCallingScreen({ navigation }) {
  const { user, token } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [stats, setStats] = useState({
    total: 0,
    new: 0,
    noAnswer: 0,
    followUp: 0,
    dueNow: 0,
    leads: 0,
    rejected: 0,
    notInterested: 0,
  });
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 50, total: 0, totalPages: 1, hasPrev: false, hasNext: false });
  const [page, setPage] = useState(1);
  const [activeTab, setActiveTab] = useState('all');
  const [loanFilter, setLoanFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);

  // Import modal state
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewData, setPreviewData] = useState(null);
  const [mapping, setMapping] = useState({});
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importing, setImporting] = useState(false);

  // Update modal state
  const [editingRow, setEditingRow] = useState(null);
  const [detailNotes, setDetailNotes] = useState([]);
  const [notesLoading, setNotesLoading] = useState(false);
  const [editStatus, setEditStatus] = useState('new');
  const [editLoanType, setEditLoanType] = useState('General');
  const [editFollowUpStr, setEditFollowUpStr] = useState('');
  const [editRemarks, setEditRemarks] = useState('');
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      const next = searchInput.trim();
      setSearchQuery((prev) => {
        if (prev !== next) setPage(1);
        return next;
      });
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchStats = useCallback(async () => {
    if (!token || !isAdmin) return;
    try {
      const res = await api.getCallingStats(token);
      if (res?.stats) setStats(res.stats);
    } catch {
      // silent refresh error
    }
  }, [token, isAdmin]);

  const fetchList = useCallback(async () => {
    if (!token || !isAdmin) return;
    setLoading(true);
    try {
      const params = { page, limit: 50, search: searchQuery, loanType: loanFilter };
      if (activeTab === 'due') params.dueBucket = 'due';
      else if (activeTab !== 'all') params.status = activeTab;

      const res = await api.getCallingList(token, params);
      setRows(res.rows || []);
      if (res.pagination) setPagination(res.pagination);
    } catch (err) {
      Alert.alert('Load Error', err.message || 'Unable to load calling data.');
    } finally {
      setLoading(false);
    }
  }, [token, isAdmin, page, activeTab, loanFilter, searchQuery]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const handlePickExcel = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'text/csv',
          'text/comma-separated-values',
          'application/csv',
          '*/*',
        ],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.length) return;
      const file = result.assets[0];
      const lower = String(file.name || '').toLowerCase();
      if (!lower.endsWith('.xlsx') && !lower.endsWith('.csv')) {
        Alert.alert('Unsupported File', 'Please select an .xlsx or .csv file.');
        return;
      }

      setImporting(true);
      const preview = await api.importCallingFile(token, file, { preview: true });
      setSelectedFile(file);
      setPreviewData(preview);
      setMapping(preview.detectedMapping || {});
      setSkipDuplicates(true);
      setImportModalOpen(true);
    } catch (err) {
      Alert.alert('Upload Error', err.message || 'Could not preview Excel file.');
    } finally {
      setImporting(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!selectedFile) return;
    if (!mapping.phone) {
      Alert.alert('Column Required', 'Please select the Mobile Number column.');
      return;
    }
    setImporting(true);
    try {
      const res = await api.importCallingFile(token, selectedFile, {
        preview: false,
        mapping,
        skipDuplicates,
      });
      setImportModalOpen(false);
      setSelectedFile(null);
      setPreviewData(null);
      const s = res.summary || {};
      Alert.alert(
        'Import Complete',
        `Imported: ${s.importedRows || 0}\nDuplicates skipped: ${s.duplicateRows || 0}\nInvalid skipped: ${s.skippedRows || 0}`
      );
      setPage(1);
      fetchStats();
      fetchList();
    } catch (err) {
      Alert.alert('Import Failed', err.message || 'Could not import calling data.');
    } finally {
      setImporting(false);
    }
  };

  const openUpdateModal = async (row) => {
    setEditingRow(row);
    setEditStatus(row.status || 'new');
    setEditLoanType(row.loan_type || 'General');
    setEditRemarks(row.remarks || '');
    setEditFollowUpStr(row.next_follow_up_at ? toIstInputString(new Date(row.next_follow_up_at)) : '');
    setEditError('');
    setDetailNotes([]);
    setNotesLoading(true);
    try {
      const res = await api.getCallingDetail(token, row.id);
      if (res?.row) setEditingRow(res.row);
      setDetailNotes(res.notes || []);
    } catch {
      // show modal with row info
    } finally {
      setNotesLoading(false);
    }
  };

  const handleSaveUpdate = async () => {
    if (!editingRow) return;
    const trimmedRemark = editRemarks.trim();
    if (editStatus !== 'new' && !trimmedRemark) {
      setEditError('Remark is mandatory when updating calling status.');
      return;
    }

    let nextFollowUpAt = null;
    if (editStatus === 'follow_up') {
      nextFollowUpAt = parseIstInputToIso(editFollowUpStr);
      if (!nextFollowUpAt) {
        setEditError('Enter valid follow-up date & time in IST (YYYY-MM-DD HH:mm), or tap a preset chip.');
        return;
      }
    } else if (editFollowUpStr.trim()) {
      nextFollowUpAt = parseIstInputToIso(editFollowUpStr);
      if (!nextFollowUpAt) {
        setEditError('Invalid follow-up date format. Use YYYY-MM-DD HH:mm.');
        return;
      }
    }

    setEditError('');
    setSaving(true);
    try {
      const res = await api.updateCallingRow(token, editingRow.id, {
        status: editStatus,
        loanType: editLoanType,
        remarks: trimmedRemark,
        nextFollowUpAt,
      });

      if (editStatus === 'follow_up' && nextFollowUpAt) {
        await scheduleCallingFollowUpNotification({
          callingId: editingRow.id,
          fullName: editingRow.full_name,
          phone: editingRow.phone,
          loanType: editLoanType,
          triggerDate: nextFollowUpAt,
        });
      }

      setEditingRow(null);
      fetchStats();
      fetchList();

      if (res?.newlyConverted && res?.convertedLeadId) {
        Alert.alert(
          'Converted to Lead!',
          `Record moved to real Leads as #${res.convertedLeadId} and Telegram alert triggered.`
        );
      }
    } catch (err) {
      setEditError(err.message || 'Unable to update calling record.');
    } finally {
      setSaving(false);
    }
  };

  const openCall = (phone) => {
    const clean = String(phone || '').replace(/\D/g, '');
    if (clean) Linking.openURL(`tel:${clean}`);
  };

  const openWhatsApp = (phone) => {
    const digits = String(phone || '').replace(/\D/g, '');
    const wa = digits.length === 10 ? `91${digits}` : digits;
    if (wa) Linking.openURL(`https://wa.me/${wa}`);
  };

  const tabCount = (key) => {
    if (key === 'all') return stats.total;
    if (key === 'due') return stats.dueNow;
    if (key === 'new') return stats.new;
    if (key === 'follow_up') return stats.followUp;
    if (key === 'no_answer') return stats.noAnswer;
    if (key === 'lead') return stats.leads;
    if (key === 'rejected') return stats.rejected;
    if (key === 'not_interested') return stats.notInterested;
    return 0;
  };

  const cycleColumnMapping = (field) => {
    const headers = previewData?.headers || [];
    if (headers.length === 0) return;
    const options = ['', ...headers];
    const currIdx = options.indexOf(mapping[field] || '');
    const nextVal = options[(currIdx + 1) % options.length];
    setMapping((prev) => ({ ...prev, [field]: nextVal || undefined }));
  };

  if (!isAdmin) {
    return (
      <ScreenShell>
        <BrandHeader
          showBack
          onBack={() => navigation.goBack()}
          showHome
          onHome={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })}
        />
        <View style={styles.unauthCard}>
          <Ionicons name="lock-closed" size={38} color={colors.danger} />
          <Text style={styles.unauthTitle}>Admin Access Only</Text>
          <Text style={styles.unauthSub}>Calling Data Upload &amp; CRM is restricted to admin accounts.</Text>
          <GradientButton title="Go Back" onPress={() => navigation.goBack()} height={44} style={{ marginTop: 14, width: '100%' }} />
        </View>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell>
      <BrandHeader
        showBack
        onBack={() => navigation.goBack()}
        showHome
        onHome={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })}
      />

      {/* Hero Banner */}
      <View style={styles.heroCard}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.heroEyebrow}>ADMIN CALLING CRM</Text>
          <Text style={styles.heroTitle}>Calling Data</Text>
          <Text style={styles.heroSub}>Upload Excel/CSV, schedule follow-ups, change loan type &amp; convert leads.</Text>
        </View>
        <TouchableOpacity
          style={styles.uploadBtn}
          onPress={handlePickExcel}
          disabled={importing}
          activeOpacity={0.85}
        >
          {importing ? (
            <ActivityIndicator color={colors.white} size="small" />
          ) : (
            <>
              <Ionicons name="cloud-upload" size={18} color={colors.white} />
              <Text style={styles.uploadBtnText}>Upload Excel</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Filter Status Pills (fixed height wrapper prevents vertical stretch) */}
      <View style={styles.pillBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillRow}
        >
          {FILTER_TABS.map((tab) => {
            const active = activeTab === tab.key;
            const count = tabCount(tab.key);
            return (
              <TouchableOpacity
                key={tab.key}
                style={[
                  styles.filterPill,
                  active && styles.filterPillActive,
                  tab.isDanger && count > 0 && !active && styles.filterPillDanger,
                ]}
                onPress={() => {
                  setActiveTab(tab.key);
                  setPage(1);
                }}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    active && styles.filterPillTextActive,
                    tab.isDanger && count > 0 && !active && { color: colors.danger },
                  ]}
                >
                  {tab.label} ({count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Search & Loan Filter */}
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search name, phone, city or remark…"
            placeholderTextColor={colors.textPlaceholder}
            value={searchInput}
            onChangeText={setSearchInput}
          />
          {Boolean(searchInput) && (
            <TouchableOpacity onPress={() => setSearchInput('')}>
              <Ionicons name="close-circle" size={16} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => {
            fetchStats();
            fetchList();
          }}
        >
          <Ionicons name="refresh" size={18} color={colors.bluePrimary} />
        </TouchableOpacity>
      </View>

      <View style={styles.loanChipBarWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
          <TouchableOpacity
            style={[styles.loanChip, !loanFilter && styles.loanChipActive]}
            onPress={() => {
              setLoanFilter('');
              setPage(1);
            }}
          >
            <Text style={[styles.loanChipText, !loanFilter && styles.loanChipTextActive]}>All Loans</Text>
          </TouchableOpacity>
          {LOAN_TYPES.map((lt) => (
            <TouchableOpacity
              key={lt}
              style={[styles.loanChip, loanFilter === lt && styles.loanChipActive]}
              onPress={() => {
                setLoanFilter(lt);
                setPage(1);
              }}
            >
              <Text style={[styles.loanChipText, loanFilter === lt && styles.loanChipTextActive]}>{lt}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Calling List */}
      {loading && rows.length === 0 ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.bluePrimary} />
        </View>
      ) : rows.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons name="document-text-outline" size={34} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>No calling records found</Text>
          <Text style={styles.emptySub}>Tap Upload Excel above to import your calling list.</Text>
        </View>
      ) : (
        <View style={{ gap: 10, marginTop: 4 }}>
          {rows.map((row) => {
            const st = STATUS_MAP[row.status] || STATUS_MAP.new;
            const isDue =
              row.status === 'follow_up' &&
              row.next_follow_up_at &&
              new Date(row.next_follow_up_at).getTime() <= Date.now();
            return (
              <View key={row.id} style={styles.rowCard}>
                <View style={styles.rowTop}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.rowName}>{row.full_name || 'Unknown'}</Text>
                    <Text style={styles.rowPhone}>+91 {row.phone}</Text>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                    <Text style={[styles.statusBadgeText, { color: st.fg }]}>{st.label}</Text>
                  </View>
                </View>

                <View style={styles.badgeWrap}>
                  <View style={styles.typeChip}>
                    <Ionicons name="pricetag" size={11} color={colors.bluePrimary} />
                    <Text style={styles.typeChipText}>{row.loan_type || 'General'}</Text>
                  </View>
                  {row.converted_lead_id ? (
                    <View style={styles.leadRefChip}>
                      <Text style={styles.leadRefText}>Lead #{row.converted_lead_id}</Text>
                    </View>
                  ) : null}
                  {row.next_follow_up_at ? (
                    <View style={[styles.dueChip, isDue && styles.dueChipOverdue]}>
                      <Ionicons name="alarm" size={11} color={isDue ? colors.danger : '#6D28D9'} />
                      <Text style={[styles.dueChipText, isDue && { color: colors.danger }]}>
                        {isDue ? 'DUE · ' : ''}{formatIST(row.next_follow_up_at)}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {row.remarks ? (
                  <Text style={styles.rowRemark} numberOfLines={2}>
                    📝 {row.remarks}
                  </Text>
                ) : null}

                <View style={styles.rowActions}>
                  <TouchableOpacity style={styles.actionCall} onPress={() => openCall(row.phone)}>
                    <Ionicons name="call" size={14} color={colors.white} />
                    <Text style={styles.actionWhiteText}>Call</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.actionWa} onPress={() => openWhatsApp(row.phone)}>
                    <Ionicons name="logo-whatsapp" size={14} color={colors.white} />
                    <Text style={styles.actionWhiteText}>WhatsApp</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.actionUpdate} onPress={() => openUpdateModal(row)}>
                    <Ionicons name="create" size={14} color={colors.bluePrimary} />
                    <Text style={styles.actionBlueText}>Update</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* Compact Pager (50/page) */}
      {pagination.total > 0 && (
        <View style={styles.pagerBar}>
          <TouchableOpacity
            style={[styles.pagerBtn, !pagination.hasPrev && styles.pagerBtnDisabled]}
            disabled={!pagination.hasPrev}
            onPress={() => setPage((p) => Math.max(1, p - 1))}
          >
            <Text style={styles.pagerBtnText}>Prev</Text>
          </TouchableOpacity>
          <Text style={styles.pagerInfo}>
            Page {pagination.page} / {pagination.totalPages} ({pagination.total})
          </Text>
          <TouchableOpacity
            style={[styles.pagerBtn, !pagination.hasNext && styles.pagerBtnDisabled]}
            disabled={!pagination.hasNext}
            onPress={() => setPage((p) => p + 1)}
          >
            <Text style={styles.pagerBtnText}>Next</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Upload Preview & Mapping Modal */}
      <Modal visible={importModalOpen} transparent animationType="slide" onRequestClose={() => setImportModalOpen(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Preview Excel Import</Text>
              <TouchableOpacity onPress={() => setImportModalOpen(false)}>
                <Ionicons name="close" size={24} color={colors.navy} />
              </TouchableOpacity>
            </View>
            <Text style={styles.previewMeta}>
              {previewData?.fileName} · {previewData?.totalRows || 0} row(s)
            </Text>
            <Text style={styles.mappingHint}>Tap a column chip below to change the detected Excel column mapping.</Text>

            <ScrollView style={{ maxHeight: 340 }}>
              {[
                { key: 'phone', label: 'Mobile Number *' },
                { key: 'fullName', label: 'Customer Name' },
                { key: 'loanType', label: 'Loan Type' },
                { key: 'loanAmount', label: 'Loan Amount' },
                { key: 'city', label: 'City / Location' },
                { key: 'remarks', label: 'Remarks' },
              ].map((f) => (
                <TouchableOpacity
                  key={f.key}
                  style={styles.mapRow}
                  onPress={() => cycleColumnMapping(f.key)}
                >
                  <Text style={styles.mapLabel}>{f.label}</Text>
                  <View style={[styles.mapValuePill, !mapping[f.key] && f.key === 'phone' && styles.mapValueMissing]}>
                    <Text style={styles.mapValueText}>{mapping[f.key] || 'Not mapped'}</Text>
                    <Ionicons name="swap-horizontal" size={14} color={colors.bluePrimary} />
                  </View>
                </TouchableOpacity>
              ))}

              <View style={styles.dupToggleRow}>
                <Text style={styles.mapLabel}>Skip duplicate mobile numbers</Text>
                <Switch
                  value={skipDuplicates}
                  onValueChange={setSkipDuplicates}
                  trackColor={{ false: '#CBD5E1', true: colors.bluePrimary }}
                  thumbColor={colors.white}
                />
              </View>
            </ScrollView>

            <GradientButton
              title={importing ? 'Importing…' : `Import ${previewData?.totalRows || 0} Rows`}
              onPress={handleConfirmImport}
              disabled={importing}
              height={46}
              style={{ marginTop: 12 }}
            />
          </View>
        </View>
      </Modal>

      {/* Update Calling Record Modal */}
      <Modal visible={Boolean(editingRow)} transparent animationType="slide" onRequestClose={() => setEditingRow(null)}>
        <View style={styles.modalBg}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHead}>
              <View>
                <Text style={styles.modalTitle}>{editingRow?.full_name || 'Update Record'}</Text>
                <Text style={styles.previewMeta}>+91 {editingRow?.phone} · #C-{editingRow?.id}</Text>
              </View>
              <TouchableOpacity onPress={() => setEditingRow(null)}>
                <Ionicons name="close" size={24} color={colors.navy} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 450 }} keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLabel}>Status *</Text>
              <View style={styles.choiceGrid}>
                {STATUS_OPTIONS.map((opt) => (
                  <TouchableOpacity
                    key={opt.key}
                    style={[
                      styles.choiceChip,
                      editStatus === opt.key && { backgroundColor: colors.bluePrimary, borderColor: colors.bluePrimary },
                    ]}
                    onPress={() => setEditStatus(opt.key)}
                  >
                    <Text style={[styles.choiceText, editStatus === opt.key && { color: colors.white }]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>
                Loan Type {editLoanType === 'General' ? '(Choose product if known)' : ''}
              </Text>
              <View style={styles.choiceGrid}>
                {LOAN_TYPES.map((lt) => (
                  <TouchableOpacity
                    key={lt}
                    style={[
                      styles.choiceChip,
                      lt === 'General' && editLoanType === 'General' && { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' },
                      editLoanType === lt && lt !== 'General' && { backgroundColor: colors.tealPrimary, borderColor: colors.tealPrimary },
                    ]}
                    onPress={() => setEditLoanType(lt)}
                  >
                    <Text
                      style={[
                        styles.choiceText,
                        editLoanType === lt && lt !== 'General' && { color: colors.white },
                      ]}
                    >
                      {lt}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>
                Next Follow-Up (IST) {editStatus === 'follow_up' ? '*' : '(optional)'}
              </Text>
              <View style={styles.presetRow}>
                {[
                  { code: '2h', label: '+2 Hours' },
                  { code: 'tmrw', label: 'Tmrw 11AM' },
                  { code: '7d', label: '+7 Days' },
                ].map((p) => (
                  <TouchableOpacity
                    key={p.code}
                    style={styles.presetChip}
                    onPress={() => {
                      setEditStatus('follow_up');
                      setEditFollowUpStr(toIstInputString(computePresetDate(p.code)));
                    }}
                  >
                    <Text style={styles.presetText}>{p.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD HH:mm (IST)"
                placeholderTextColor={colors.textPlaceholder}
                value={editFollowUpStr}
                onChangeText={setEditFollowUpStr}
              />

              <Text style={styles.fieldLabel}>
                Remark {editStatus !== 'new' ? '*' : '(optional)'}
              </Text>
              <View style={styles.choiceGrid}>
                {QUICK_REMARKS.map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={styles.quickRemChip}
                    onPress={() => setEditRemarks(r)}
                  >
                    <Text style={styles.quickRemText}>{r}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={[styles.input, styles.textarea]}
                multiline
                placeholder="Enter call remark (mandatory for status update)…"
                placeholderTextColor={colors.textPlaceholder}
                value={editRemarks}
                onChangeText={setEditRemarks}
              />

              {editError ? <Text style={styles.errorText}>⚠️ {editError}</Text> : null}

              {/* Note Timeline */}
              <Text style={[styles.fieldLabel, { marginTop: 14 }]}>History Timeline</Text>
              {notesLoading ? (
                <ActivityIndicator size="small" color={colors.bluePrimary} />
              ) : detailNotes.length === 0 ? (
                <Text style={styles.noNotes}>No updates logged yet.</Text>
              ) : (
                detailNotes.slice(0, 12).map((n) => (
                  <View key={n.id} style={styles.noteItem}>
                    <Text style={styles.noteContent}>{n.content}</Text>
                    <Text style={styles.noteMeta}>{n.created_by} · {formatIST(n.created_at)}</Text>
                  </View>
                ))
              )}
            </ScrollView>

            <GradientButton
              title={saving ? 'Saving…' : editStatus === 'lead' ? 'Save & Convert to Lead' : 'Save Update'}
              onPress={handleSaveUpdate}
              disabled={saving}
              height={46}
              style={{ marginTop: 12 }}
            />
          </View>
        </View>
      </Modal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EAF3FF',
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 14,
    marginTop: 6,
    ...shadows.soft,
  },
  heroEyebrow: { fontSize: 10, fontWeight: '800', color: colors.tealPrimary, letterSpacing: 0.7 },
  heroTitle: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 1 },
  heroSub: { fontSize: 11.5, color: colors.textSecondary, marginTop: 3, lineHeight: 16 },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.bluePrimary,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: radii.md,
    ...shadows.button,
  },
  uploadBtnText: { fontSize: 12, fontWeight: '800', color: colors.white },
  pillBarWrap: { height: 42, marginTop: 10 },
  loanChipBarWrap: { height: 34, marginTop: 6 },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingRight: 10 },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterPillActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  filterPillDanger: { borderColor: colors.dangerBorder, backgroundColor: colors.dangerTint },
  filterPillText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  filterPillTextActive: { color: colors.white },
  loanChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: '#F1F5F9',
  },
  loanChipActive: { backgroundColor: colors.tealPrimary },
  loanChipText: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  loanChipTextActive: { color: colors.white },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 10,
    height: 40,
    gap: 6,
  },
  searchInput: { flex: 1, fontSize: 13, color: colors.navy },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: { paddingVertical: 40, alignItems: 'center' },
  emptyBox: {
    marginTop: 18,
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 28,
    alignItems: 'center',
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: colors.navy, marginTop: 8 },
  emptySub: { fontSize: 12, color: colors.textMuted, marginTop: 4, textAlign: 'center' },
  rowCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 12,
    ...shadows.soft,
  },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  rowName: { fontSize: 15, fontWeight: '800', color: colors.navy },
  rowPhone: { fontSize: 12.5, color: colors.textSecondary, fontWeight: '600', marginTop: 1 },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: radii.pill },
  statusBadgeText: { fontSize: 11, fontWeight: '800' },
  badgeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.blueTint,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  typeChipText: { fontSize: 11, fontWeight: '700', color: colors.bluePrimary },
  leadRefChip: {
    backgroundColor: colors.greenTint,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  leadRefText: { fontSize: 11, fontWeight: '800', color: colors.greenText },
  dueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#F5F3FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  dueChipOverdue: { backgroundColor: colors.dangerTint },
  dueChipText: { fontSize: 10.5, fontWeight: '700', color: '#6D28D9' },
  rowRemark: { fontSize: 12, color: colors.textSecondary, marginTop: 8, lineHeight: 16 },
  rowActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  actionCall: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: colors.navy,
    borderRadius: radii.sm,
    paddingVertical: 8,
  },
  actionWa: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: colors.greenWhatsApp,
    borderRadius: radii.sm,
    paddingVertical: 8,
  },
  actionUpdate: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: colors.blueTint,
    borderRadius: radii.sm,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionWhiteText: { fontSize: 12, fontWeight: '700', color: colors.white },
  actionBlueText: { fontSize: 12, fontWeight: '800', color: colors.bluePrimary },
  pagerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingVertical: 8,
  },
  pagerBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.sm,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pagerBtnDisabled: { opacity: 0.45 },
  pagerBtnText: { fontSize: 12, fontWeight: '700', color: colors.navy },
  pagerInfo: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  unauthCard: {
    marginTop: 40,
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    padding: 24,
    alignItems: 'center',
    ...shadows.card,
  },
  unauthTitle: { fontSize: 18, fontWeight: '800', color: colors.navy, marginTop: 10 },
  unauthSub: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginTop: 6 },
  modalBg: { flex: 1, backgroundColor: 'rgba(11,34,83,0.5)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    maxHeight: '88%',
  },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.navy },
  previewMeta: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
  mappingHint: { fontSize: 11.5, color: colors.textMuted, marginTop: 4, marginBottom: 10 },
  mapRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  mapLabel: { fontSize: 13, fontWeight: '700', color: colors.navy },
  mapValuePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.blueTint,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  mapValueMissing: { backgroundColor: colors.dangerTint },
  mapValueText: { fontSize: 12, fontWeight: '700', color: colors.bluePrimary },
  dupToggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
  },
  fieldLabel: { fontSize: 12, fontWeight: '800', color: colors.navy, marginTop: 10, marginBottom: 5 },
  choiceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  choiceChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  choiceText: { fontSize: 11.5, fontWeight: '700', color: colors.navy },
  presetRow: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  presetChip: {
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  presetText: { fontSize: 11, fontWeight: '700', color: '#4338CA' },
  quickRemChip: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.sm,
  },
  quickRemText: { fontSize: 11, color: colors.textSecondary, fontWeight: '600' },
  input: {
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: 11,
    height: 42,
    fontSize: 13.5,
    color: colors.navy,
  },
  textarea: { height: 78, paddingTop: 9, textAlignVertical: 'top', marginTop: 6 },
  errorText: { color: colors.danger, fontSize: 12, fontWeight: '700', marginTop: 8 },
  noNotes: { fontSize: 12, color: colors.textMuted, fontStyle: 'italic' },
  noteItem: {
    backgroundColor: '#F8FAFC',
    borderRadius: radii.sm,
    padding: 8,
    marginBottom: 6,
    borderLeftWidth: 3,
    borderLeftColor: colors.bluePrimary,
  },
  noteContent: { fontSize: 12, color: colors.navy, lineHeight: 16 },
  noteMeta: { fontSize: 10, color: colors.textMuted, marginTop: 3 },
});

