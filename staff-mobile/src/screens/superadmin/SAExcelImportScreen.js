import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Alert, Modal, StyleSheet } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { LoadingOverlay } from '../../components/AnimatedLoader';
import { SectionCard, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi, API_BASE_URL } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const MAP_FIELDS = [
  { key: 'phone', label: 'Mobile Number *' },
  { key: 'fullName', label: 'Customer Name' },
  { key: 'alternateMobile', label: 'Alternate Mobile' },
  { key: 'email', label: 'Email' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'pincode', label: 'Pincode' },
  { key: 'loanType', label: 'Loan Type' },
  { key: 'loanAmount', label: 'Loan Amount' },
  { key: 'employmentType', label: 'Employment Type' },
  { key: 'companyName', label: 'Company Name' },
  { key: 'source', label: 'Source' },
  { key: 'remarks', label: 'Remarks' },
];

export default function SAExcelImportScreen({ navigation }) {
  const { token } = useStaffAuth();
  const [preview, setPreview] = useState(null);
  const [mapping, setMapping] = useState({});
  const [dupStrategy, setDupStrategy] = useState('skip');
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState(null);
  const [history, setHistory] = useState([]);
  const [errorsModal, setErrorsModal] = useState({ open: false, batchId: null, rows: [] });

  const loadHistory = useCallback(async () => {
    try {
      const res = await staffApi.getImportHistory(token);
      setHistory(res.batches || []);
    } catch {
      // ignore
    }
  }, [token]);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const pickFile = async () => {
    try {
      const pick = await DocumentPicker.getDocumentAsync({ type: ['*/*'], copyToCacheDirectory: true });
      if (pick.canceled || !pick.assets?.length) return;
      const asset = pick.assets[0];
      const low = String(asset.name || '').toLowerCase();
      if (!low.endsWith('.xlsx') && !low.endsWith('.csv')) {
        Alert.alert('Unsupported File', 'Select an .xlsx or .csv file. (Re-save legacy binary .xls as .xlsx first.)');
        return;
      }
      setBusy(true);
      setSummary(null);
      const res = await staffApi.previewImport(token, asset);
      setPreview(res);
      setMapping(res.detectedMapping || {});
    } catch (err) {
      Alert.alert('Upload Error', err.message);
    } finally {
      setBusy(false);
    }
  };

  const cycleField = (field) => {
    if (!preview?.headers?.length) return;
    const opts = ['', ...preview.headers];
    const next = opts[(opts.indexOf(mapping[field] || '') + 1) % opts.length];
    setMapping((p) => ({ ...p, [field]: next || undefined }));
  };

  const confirm = async () => {
    if (!preview?.previewId || !mapping.phone) {
      Alert.alert('Column Required', 'Please map the Mobile Number column first.');
      return;
    }
    setBusy(true);
    try {
      const res = await staffApi.confirmImport(token, {
        previewId: preview.previewId,
        mapping,
        duplicateStrategy: dupStrategy,
      });
      setPreview(null);
      setSummary(res);
      loadHistory();
    } catch (err) {
      Alert.alert('Import Failed', err.message);
    } finally {
      setBusy(false);
    }
  };

  const viewErrors = async (batchId) => {
    try {
      const res = await staffApi.getImportErrors(token, batchId);
      setErrorsModal({ open: true, batchId, rows: res.errors || [] });
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const downloadErrorsCsv = async (batchId) => {
    try {
      const path = `${FileSystem.cacheDirectory}import-${batchId}-errors.csv`;
      const dl = await FileSystem.downloadAsync(
        `${API_BASE_URL}/api/staff/leads/import/${batchId}/errors.csv`,
        path,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(dl.uri, { mimeType: 'text/csv', dialogTitle: 'Import Error Report' });
      } else {
        Alert.alert('Saved', dl.uri);
      }
    } catch (err) {
      Alert.alert('Export Error', err.message);
    }
  };

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />
      <Text style={styles.title}>Excel / CSV Lead Import</Text>
      <Text style={styles.sub}>10-step validated import with flexible column mapping &amp; duplicate detection</Text>

      <GradientButton
        title={busy ? 'Processing…' : 'Select Excel / CSV File'}
        onPress={pickFile}
        disabled={busy}
        leftIcon={<Ionicons name="cloud-upload" size={20} color={colors.white} />}
        style={{ marginTop: 12 }}
      />

      {summary && (
        <SectionCard title={summary.importStatus === 'processing' ? 'Import Running in Background' : 'Import Complete'} subtitle={`Batch #${summary.batchId}`}>
          <Text style={styles.meta}>Total Rows: {summary.totalRows ?? '—'} · Valid: {summary.validRows ?? '—'}</Text>
          <Text style={styles.meta}>Imported: {summary.importedRows ?? '—'} · Duplicates: {summary.duplicateRows ?? '—'} · Invalid: {summary.invalidRows ?? '—'}</Text>
        </SectionCard>
      )}

      {preview && (
        <SectionCard title={`Preview: ${preview.fileName}`} subtitle={`${preview.totalRows} rows • Valid: ${preview.validRows} • Duplicate: ${preview.duplicateRows} • Invalid: ${preview.invalidRows}`}>
          <Text style={styles.hint}>Tap any row below to cycle its mapped Excel column.</Text>
          {MAP_FIELDS.map((f) => (
            <TouchableOpacity key={f.key} style={styles.mapRow} onPress={() => cycleField(f.key)}>
              <Text style={styles.mapLabel}>{f.label}</Text>
              <View style={[styles.mapPill, !mapping[f.key] && f.key === 'phone' && { backgroundColor: '#FEE2E2' }]}>
                <Text style={styles.mapTxt}>{mapping[f.key] || 'Not mapped'}</Text>
                <Ionicons name="swap-horizontal" size={13} color={colors.bluePrimary} />
              </View>
            </TouchableOpacity>
          ))}

          <Text style={staffStyles.label}>Duplicate Handling</Text>
          <View style={[staffStyles.row, { marginTop: 4 }]}>
            {[
              { k: 'skip', l: 'Skip' },
              { k: 'update', l: 'Update Existing' },
              { k: 'create', l: 'Import New' },
            ].map((s) => (
              <TouchableOpacity
                key={s.k}
                style={[staffStyles.chip, dupStrategy === s.k && staffStyles.chipActive]}
                onPress={() => setDupStrategy(s.k)}
              >
                <Text style={[staffStyles.chipText, dupStrategy === s.k && staffStyles.chipTextActive]}>{s.l}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <GradientButton title="Confirm & Save Leads" onPress={confirm} disabled={busy} height={46} style={{ marginTop: 14 }} />
        </SectionCard>
      )}

      <SectionCard title="Import History" subtitle="Past uploads & error reports">
        {history.length === 0 ? (
          <Text style={styles.meta}>No imports yet.</Text>
        ) : history.map((b) => (
          <View key={b.id} style={styles.histRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.histTitle}>#{b.id} · {b.file_name}</Text>
              <Text style={styles.meta}>
                {formatIST(b.created_at)} · Imported {b.imported_rows}/{b.total_rows} · Dup {b.duplicate_rows} · Fail {b.failed_rows || b.skipped_rows}
              </Text>
            </View>
            {(b.invalid_rows > 0 || b.failed_rows > 0) && (
              <TouchableOpacity style={styles.errBtn} onPress={() => viewErrors(b.id)}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#B91C1C' }}>Errors</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}
      </SectionCard>

      <Modal visible={errorsModal.open} transparent animationType="slide" onRequestClose={() => setErrorsModal({ open: false, batchId: null, rows: [] })}>
        <View style={staffStyles.modalBg}>
          <View style={staffStyles.modalSheet}>
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>Import #{errorsModal.batchId} Errors</Text>
              <TouchableOpacity onPress={() => setErrorsModal({ open: false, batchId: null, rows: [] })}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 340 }}>
              {errorsModal.rows.map((e) => (
                <View key={e.id} style={styles.histRow}>
                  <Text style={styles.histTitle}>Row {e.row_number} ({e.column_name})</Text>
                  <Text style={styles.meta}>{e.error_message}: "{e.original_value}"</Text>
                </View>
              ))}
            </ScrollView>
            <GradientButton
              title="Export Error Report (.csv)"
              onPress={() => downloadErrorsCsv(errorsModal.batchId)}
              height={44}
              style={{ marginTop: 10 }}
            />
          </View>
        </View>
      </Modal>
      <LoadingOverlay visible={busy} text="Processing Excel / CSV…" subtext="Validating & syncing leads with database" />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  hint: { fontSize: 11.5, color: colors.textMuted, marginBottom: 6 },
  meta: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
  mapRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  mapLabel: { fontSize: 12.5, fontWeight: '700', color: colors.navy },
  mapPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.blueTint, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radii.pill },
  mapTxt: { fontSize: 11.5, fontWeight: '700', color: colors.bluePrimary },
  histRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  histTitle: { fontSize: 13, fontWeight: '800', color: colors.navy },
  errBtn: { backgroundColor: '#FEE2E2', paddingHorizontal: 9, paddingVertical: 5, borderRadius: radii.sm },
});

