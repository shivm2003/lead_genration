import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, Modal, ScrollView, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { LoadingState, EmptyState, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

export default function SAAdminsScreen({ navigation }) {
  const { token, user: currentUser, logout } = useStaffAuth();
  const [admins, setAdmins] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [detailTarget, setDetailTarget] = useState(null);
  const [detailData, setDetailData] = useState({ admin: null, logs: [] });

  const openDetails = async (a) => {
    setDetailTarget(a);
    setDetailData({ admin: a, logs: [] });
    try {
      const [dRes, lRes] = await Promise.all([
        staffApi.getAdminDetail(token, a.id),
        staffApi.getAdminActivityLogs(token, a.id),
      ]);
      setDetailData({ admin: dRes.admin || a, logs: lRes.logs || [] });
    } catch {
      // keep existing
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffApi.getAdmins(token, { search: search.trim() });
      setAdmins(res.admins || []);
    } catch (err) {
      Alert.alert('Load Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token, search]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setFullName(''); setPhone(''); setEmail(''); setEmployeeId(''); setPassword('');
    setFormOpen(true);
  };

  const openEdit = (a) => {
    setEditing(a);
    setFullName(a.fullName || ''); setPhone(a.phone || ''); setEmail(a.email || ''); setEmployeeId(a.employeeId || ''); setPassword('');
    setFormOpen(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (editing) {
        await staffApi.updateAdmin(token, editing.id, { fullName, phone, email, employeeId });
      } else {
        await staffApi.createAdmin(token, { fullName, phone, email, employeeId, password });
      }
      setFormOpen(false);
      load();
    } catch (err) {
      Alert.alert('Save Failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = (a) => {
    const next = !a.isActive;
    Alert.alert(
      `${next ? 'Activate' : 'Deactivate'} Admin`,
      `${next ? 'Activate' : 'Deactivate and revoke sessions for'} ${a.fullName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: next ? 'Activate' : 'Deactivate',
          style: next ? 'default' : 'destructive',
          onPress: async () => {
            try {
              await staffApi.setAdminStatus(token, a.id, next);
              load();
            } catch (err) {
              Alert.alert('Error', err.message);
            }
          },
        },
      ]
    );
  };

  const toggleRole = (a) => {
    const nextRole = a.staffRole === 'SUPER_ADMIN' ? 'ADMIN' : 'SUPER_ADMIN';
    const label = nextRole === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin';
    const isSelf = Number(a.id) === Number(currentUser?.id);
    Alert.alert(
      `Change Role to ${label}`,
      `Change ${a.fullName}'s role to ${label}? ${isSelf ? 'You' : 'They'} will be signed out and must login again to load the new screens.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Make ${label}`,
          onPress: async () => {
            try {
              await staffApi.setAdminRole(token, a.id, nextRole);
              if (isSelf) {
                await logout();
                return;
              }
              Alert.alert('Role Updated', `${a.fullName} is now ${label}. They must login again for the new screens.`);
              load();
            } catch (err) {
              Alert.alert('Cannot Change Role', err.message);
            }
          },
        },
      ]
    );
  };

  const handleResetPassword = async () => {
    if (!resetTarget || newPassword.length < 8) {
      Alert.alert('Weak Password', 'Enter at least 8 characters.');
      return;
    }
    try {
      await staffApi.resetAdminPassword(token, resetTarget.id, newPassword);
      setResetTarget(null);
      setNewPassword('');
      Alert.alert('Done', 'Password reset and active sessions revoked.');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />

      <View style={styles.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Admin Management</Text>
          <Text style={styles.sub}>Create, edit, activate/deactivate staff accounts</Text>
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={openCreate}>
          <Ionicons name="person-add" size={16} color={colors.white} />
          <Text style={styles.addTxt}>Add</Text>
        </TouchableOpacity>
      </View>

      <TextInput
        style={[staffStyles.input, { marginTop: 10, marginBottom: 10 }]}
        placeholder="Search name, phone, email, employee ID…"
        placeholderTextColor={colors.textPlaceholder}
        value={search}
        onChangeText={setSearch}
      />

      {loading && admins.length === 0 ? (
        <LoadingState />
      ) : admins.length === 0 ? (
        <EmptyState title="No admins found" subtitle="Tap Add above to create your first calling admin." />
      ) : (
        admins.map((a) => (
          <View key={a.id} style={staffStyles.listCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{a.fullName} {a.staffRole === 'SUPER_ADMIN' ? '★' : ''}</Text>
                <Text style={styles.meta}>
                  {a.employeeId || 'No ID'} · +91 {a.phone} · {a.email}
                </Text>
                <Text style={styles.meta}>
                  {a.assignedLeads} leads · {a.completedFollowups} follow-ups · {a.callsToday} calls today
                </Text>
                <Text style={styles.meta}>
                  Fixed: {a.fixedStaffRole || 'ADMIN'} · View: {a.staffRole || 'ADMIN'}
                </Text>
                <Text style={styles.meta}>
                  Last Login: {formatIST(a.lastLoginAt)} · Last Active: {formatIST(a.lastActiveAt)}
                </Text>
              </View>
              <View style={[styles.badge, { backgroundColor: a.isActive ? '#DCFCE7' : '#FEE2E2' }]}>
                <Text style={{ fontSize: 10.5, fontWeight: '800', color: a.isActive ? '#166534' : '#B91C1C' }}>
                  {a.isActive ? 'ACTIVE' : 'INACTIVE'}
                </Text>
              </View>
            </View>

            <View style={[staffStyles.row, { marginTop: 10 }]}>
              <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: colors.blueTint }]} onPress={() => openEdit(a)}>
                <Ionicons name="create" size={13} color={colors.bluePrimary} />
                <Text style={[staffStyles.actionTxt, { color: colors.bluePrimary }]}>Edit</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#ECFDF5' }]} onPress={() => openDetails(a)}>
                <Ionicons name="stats-chart" size={13} color="#047857" />
                <Text style={[staffStyles.actionTxt, { color: '#047857' }]}>Perf</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[staffStyles.actionBtn, { backgroundColor: '#F5F3FF' }]} onPress={() => { setResetTarget(a); setNewPassword(''); }}>
                <Ionicons name="key" size={13} color="#6D28D9" />
                <Text style={[staffStyles.actionTxt, { color: '#6D28D9' }]}>Reset Pwd</Text>
              </TouchableOpacity>
            </View>
            <View style={[staffStyles.row, { marginTop: 7 }]}>
              {a.canSwitchRole && (
                <TouchableOpacity
                  style={[staffStyles.actionBtn, { backgroundColor: a.staffRole === 'SUPER_ADMIN' ? '#FFFBEB' : '#EEF2FF' }]}
                  onPress={() => toggleRole(a)}
                >
                  <Ionicons name="swap-horizontal" size={13} color={a.staffRole === 'SUPER_ADMIN' ? '#B45309' : '#4338CA'} />
                  <Text style={[staffStyles.actionTxt, { color: a.staffRole === 'SUPER_ADMIN' ? '#B45309' : '#4338CA' }]}>
                    {a.staffRole === 'SUPER_ADMIN' ? 'Switch to Admin View' : 'Switch to Super Admin View'}
                  </Text>
                </TouchableOpacity>
              )}
              {a.fixedStaffRole !== 'SUPER_ADMIN' && (
                <TouchableOpacity
                  style={[staffStyles.actionBtn, { backgroundColor: a.isActive ? '#FEE2E2' : '#DCFCE7' }]}
                  onPress={() => toggleStatus(a)}
                >
                  <Text style={[staffStyles.actionTxt, { color: a.isActive ? '#B91C1C' : '#166534' }]}>
                    {a.isActive ? 'Deactivate' : 'Activate'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))
      )}

      {/* Create/Edit Modal */}
      <Modal visible={formOpen} transparent animationType="slide" onRequestClose={() => setFormOpen(false)}>
        <View style={staffStyles.modalBg}>
          <View style={staffStyles.modalSheet}>
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>{editing ? 'Edit Admin' : 'Create New Admin'}</Text>
              <TouchableOpacity onPress={() => setFormOpen(false)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={staffStyles.label}>Full Name *</Text>
              <TextInput style={staffStyles.input} value={fullName} onChangeText={setFullName} placeholder="Rahul Sharma" />
              <Text style={staffStyles.label}>Employee ID</Text>
              <TextInput style={staffStyles.input} value={employeeId} onChangeText={setEmployeeId} placeholder="EMP-101 (auto if blank)" />
              <Text style={staffStyles.label}>Mobile Number *</Text>
              <TextInput style={staffStyles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="10-digit mobile" />
              <Text style={staffStyles.label}>Email *</Text>
              <TextInput style={staffStyles.input} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="name@loansolutions.in" />
              {!editing && (
                <>
                  <Text style={staffStyles.label}>Initial Password (min 8 chars) *</Text>
                  <TextInput style={staffStyles.input} value={password} onChangeText={setPassword} secureTextEntry placeholder="Temporary secure password" />
                </>
              )}
            </ScrollView>
            <GradientButton title={saving ? 'Saving…' : editing ? 'Save Changes' : 'Create Admin'} onPress={handleSave} disabled={saving} height={46} style={{ marginTop: 12 }} />
          </View>
        </View>
      </Modal>

      {/* Reset Password Modal */}
      <Modal visible={Boolean(resetTarget)} transparent animationType="fade" onRequestClose={() => setResetTarget(null)}>
        <View style={staffStyles.modalBg}>
          <View style={staffStyles.modalSheet}>
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>Reset Password</Text>
              <TouchableOpacity onPress={() => setResetTarget(null)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <Text style={styles.meta}>Setting a new password for {resetTarget?.fullName} will revoke all active sessions.</Text>
            <Text style={staffStyles.label}>New Password *</Text>
            <TextInput style={staffStyles.input} value={newPassword} onChangeText={setNewPassword} secureTextEntry placeholder="Minimum 8 characters" />
            <GradientButton title="Reset Password" onPress={handleResetPassword} height={46} style={{ marginTop: 14 }} />
          </View>
        </View>
      </Modal>

      {/* Admin Performance & Activity Drill-Down */}
      <Modal visible={Boolean(detailTarget)} transparent animationType="slide" onRequestClose={() => setDetailTarget(null)}>
        <View style={staffStyles.modalBg}>
          <View style={staffStyles.modalSheet}>
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>{detailData.admin?.fullName || 'Admin'}</Text>
              <TouchableOpacity onPress={() => setDetailTarget(null)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <Text style={styles.meta}>
              Assigned: {detailData.admin?.assignedLeads ?? 0} · Converted: {detailData.admin?.convertedLeads ?? 0} · Total Calls: {detailData.admin?.totalCalls ?? 0}
            </Text>
            <Text style={staffStyles.label}>Recent Activity Events</Text>
            <ScrollView style={{ maxHeight: 320 }}>
              {detailData.logs.length === 0 ? <Text style={styles.meta}>No activity events yet.</Text> : detailData.logs.slice(0, 30).map((l) => (
                <View key={l.id} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.borderLight }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: colors.navy }}>{l.event_type} · {l.screen_name || '—'}</Text>
                  <Text style={styles.meta}>{formatIST(l.event_timestamp)}</Text>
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
  headRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  title: { fontSize: 21, fontWeight: '900', color: colors.navy },
  sub: { fontSize: 12, color: colors.textSecondary },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.bluePrimary, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radii.md },
  addTxt: { color: colors.white, fontSize: 13, fontWeight: '800' },
  name: { fontSize: 15, fontWeight: '800', color: colors.navy },
  meta: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radii.pill },
});

