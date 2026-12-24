import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, Modal, ScrollView, Switch, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { LoadingState, EmptyState, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const CATEGORIES = ['First Introduction', 'Home Loan', 'Loan Against Property', 'Personal Loan', 'Business Loan', 'Follow-up', 'Document Reminder', 'Interested Customer', 'Application Assistance'];
const VARIABLES = ['{{customer_name}}', '{{admin_name}}', '{{loan_type}}', '{{loan_amount}}', '{{company_name}}', '{{contact_number}}'];

export default function SAWhatsAppTemplatesScreen({ navigation }) {
  const { token, user } = useStaffAuth();
  const [templates, setTemplates] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [loanType, setLoanType] = useState('All');
  const [body, setBody] = useState('');
  const [versionsModal, setVersionsModal] = useState({ open: false, title: '', items: [] });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffApi.getWhatsAppTemplates(token);
      setTemplates(res.templates || []);
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const openCreate = () => {
    setEditing(null); setName(''); setCategory(CATEGORIES[0]); setLoanType('All');
    setBody('Hello {{customer_name}},\n\nGreetings from {{company_name}} regarding your {{loan_type}} enquiry.\n\nRegards,\n{{admin_name}}');
    setFormOpen(true);
  };

  const openEdit = (t) => {
    setEditing(t); setName(t.template_name); setCategory(t.category); setLoanType(t.loan_type || 'All'); setBody(t.message_body);
    setFormOpen(true);
  };

  const save = async () => {
    if (!name.trim() || !body.trim()) {
      Alert.alert('Required', 'Template name and message body are required.');
      return;
    }
    try {
      if (editing) await staffApi.updateWhatsAppTemplate(token, editing.id, { templateName: name, category, loanType, messageBody: body });
      else await staffApi.createWhatsAppTemplate(token, { templateName: name, category, loanType, messageBody: body });
      setFormOpen(false);
      load();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const toggleActive = async (t, val) => {
    await staffApi.setWhatsAppTemplateStatus(token, t.id, val).catch((e) => Alert.alert('Error', e.message));
    load();
  };

  const openVersions = async (t) => {
    const res = await staffApi.getWhatsAppTemplateVersions(token, t.id).catch(() => ({ versions: [] }));
    setVersionsModal({ open: true, title: t.template_name, items: res.versions || [] });
  };

  const archiveTpl = (t) => {
    Alert.alert('Archive Template', `Archive "${t.template_name}"? It will be hidden from admins.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Archive', style: 'destructive', onPress: async () => { await staffApi.archiveWhatsAppTemplate(token, t.id); load(); } },
    ]);
  };

  const renderedPreview = body
    .replace(/\{\{\s*customer_name\s*\}\}/gi, 'Priya Sharma')
    .replace(/\{\{\s*admin_name\s*\}\}/gi, user?.fullName || 'Team Member')
    .replace(/\{\{\s*loan_type\s*\}\}/gi, loanType === 'All' ? 'Home Loan' : loanType)
    .replace(/\{\{\s*loan_amount\s*\}\}/gi, '₹25,00,000')
    .replace(/\{\{\s*company_name\s*\}\}/gi, 'Loan Solutions')
    .replace(/\{\{\s*contact_number\s*\}\}/gi, user?.phone || '9876543210');

  const filteredTemplates = templates.filter((t) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${t.template_name} ${t.category} ${t.message_body}`.toLowerCase().includes(q);
  });

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />
      <View style={styles.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>WhatsApp Templates</Text>
          <Text style={styles.sub}>Inactive templates are hidden from Admins</Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={openCreate}>
          <Ionicons name="add" size={18} color={colors.white} />
          <Text style={styles.addTxt}>New</Text>
        </TouchableOpacity>
      </View>

      <TextInput
        style={[staffStyles.input, { marginTop: 8, marginBottom: 4 }]}
        placeholder="Search template name, category or text…"
        placeholderTextColor={colors.textPlaceholder}
        value={search}
        onChangeText={setSearch}
      />

      {loading && templates.length === 0 ? (
        <LoadingState />
      ) : filteredTemplates.length === 0 ? (
        <EmptyState icon="logo-whatsapp" title="No templates match" />
      ) : filteredTemplates.map((t) => (
        <View key={t.id} style={[staffStyles.listCard, { marginTop: 8 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{t.template_name} (v{t.version})</Text>
              <Text style={styles.meta}>{t.category} · {t.loan_type}</Text>
            </View>
            <Switch value={Boolean(t.is_active)} onValueChange={(v) => toggleActive(t, v)} trackColor={{ false: '#CBD5E1', true: '#12B76A' }} />
          </View>
          <Text style={styles.bodyPreview} numberOfLines={3}>{t.message_body}</Text>
          <View style={[staffStyles.row, { marginTop: 8 }]}>
            <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: colors.blueTint }]} onPress={() => openEdit(t)}>
              <Text style={[staffStyles.actionTxt, { color: colors.bluePrimary }]}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#F1F5F9' }]} onPress={async () => { await staffApi.duplicateWhatsAppTemplate(token, t.id); load(); }}>
              <Text style={[staffStyles.actionTxt, { color: colors.navy }]}>Duplicate</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#F5F3FF' }]} onPress={() => openVersions(t)}>
              <Text style={[staffStyles.actionTxt, { color: '#6D28D9' }]}>Versions</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#FEE2E2' }]} onPress={() => archiveTpl(t)}>
              <Text style={[staffStyles.actionTxt, { color: '#B91C1C' }]}>Archive</Text>
            </TouchableOpacity>
          </View>
        </View>
      ))}

      <Modal visible={formOpen} transparent animationType="slide" onRequestClose={() => setFormOpen(false)}>
        <View style={staffStyles.modalBg}>
          <View style={staffStyles.modalSheet}>
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>{editing ? 'Edit Template' : 'New Template'}</Text>
              <TouchableOpacity onPress={() => setFormOpen(false)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={staffStyles.label}>Template Name *</Text>
              <TextInput style={staffStyles.input} value={name} onChangeText={setName} />
              <Text style={staffStyles.label}>Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {CATEGORIES.map((c) => (
                  <TouchableOpacity key={c} style={[staffStyles.chip, category === c && staffStyles.chipActive]} onPress={() => setCategory(c)}>
                    <Text style={[staffStyles.chipText, category === c && staffStyles.chipTextActive]}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <Text style={staffStyles.label}>Insert Dynamic Variable</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
                {VARIABLES.map((v) => (
                  <TouchableOpacity key={v} style={styles.varChip} onPress={() => setBody((b) => `${b} ${v}`)}>
                    <Text style={styles.varTxt}>{v}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={staffStyles.label}>Message Body *</Text>
              <TextInput style={[staffStyles.input, { height: 110, paddingTop: 10, textAlignVertical: 'top' }]} multiline value={body} onChangeText={setBody} />
              <Text style={staffStyles.label}>Live Preview</Text>
              <Text style={styles.bodyPreview}>{renderedPreview}</Text>
            </ScrollView>
            <GradientButton title="Save Template" onPress={save} height={46} style={{ marginTop: 12 }} />
          </View>
        </View>
      </Modal>

      <Modal visible={versionsModal.open} transparent animationType="slide" onRequestClose={() => setVersionsModal({ open: false, title: '', items: [] })}>
        <View style={staffStyles.modalBg}>
          <View style={staffStyles.modalSheet}>
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>Versions: {versionsModal.title}</Text>
              <TouchableOpacity onPress={() => setVersionsModal({ open: false, title: '', items: [] })}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              {versionsModal.items.map((v) => (
                <View key={v.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.borderLight }}>
                  <Text style={styles.name}>v{v.version} · {formatIST(v.created_at)}</Text>
                  <Text style={styles.meta}>{v.message_body}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  headRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  title: { fontSize: 21, fontWeight: '900', color: colors.navy },
  sub: { fontSize: 12, color: colors.textSecondary },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#12B76A', paddingHorizontal: 13, paddingVertical: 9, borderRadius: radii.md },
  addTxt: { color: colors.white, fontSize: 13, fontWeight: '800' },
  name: { fontSize: 14.5, fontWeight: '800', color: colors.navy },
  meta: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
  bodyPreview: { fontSize: 12, color: colors.textPrimary, marginTop: 6, backgroundColor: '#F0FDF4', padding: 8, borderRadius: radii.sm },
  varChip: { backgroundColor: '#EEF2FF', paddingHorizontal: 8, paddingVertical: 4, borderRadius: radii.sm },
  varTxt: { fontSize: 10.5, fontWeight: '700', color: '#4338CA' },
});

