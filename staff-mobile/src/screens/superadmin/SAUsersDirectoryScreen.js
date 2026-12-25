import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import { LoadingState, EmptyState, formatIST, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const ROLE_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'user', label: 'Customers' },
  { key: 'staff_admin', label: 'Admins' },
  { key: 'super_admin', label: 'Super Admins' },
];

export default function SAUsersDirectoryScreen({ navigation, route }) {
  const { token } = useStaffAuth();
  const [role, setRole] = useState(route.params?.initialRole || 'all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState({ totalUsers: 0, customerUsers: 0, adminUsers: 0, superAdminUsers: 0 });
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await staffApi.getSuperAdminUsers(token, { role, search: search.trim(), page, pageSize: 50 });
      if (res.summary) setSummary(res.summary);
      setUsers(res.users || []);
      if (res.pagination) setPagination(res.pagination);
    } catch (err) {
      Alert.alert('Load Error', err.message);
    } finally {
      setLoading(false);
    }
  }, [token, role, search, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const roleBadge = (r) => {
    if (r === 'super_admin' || r === 'admin') return { bg: '#FEF3C7', fg: '#B45309', label: 'SUPER ADMIN' };
    if (r === 'staff_admin') return { bg: '#DBEAFE', fg: '#1D4ED8', label: 'ADMIN' };
    return { bg: '#DCFCE7', fg: '#166534', label: 'CUSTOMER' };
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

      <Text style={styles.title}>Users Directory ({summary.totalUsers})</Text>
      <View style={styles.sumStrip}>
        <TouchableOpacity style={styles.sumBox} onPress={() => { setRole('user'); setPage(1); }}>
          <Text style={[styles.sumNum, { color: '#166534' }]}>{summary.customerUsers}</Text>
          <Text style={styles.sumLbl}>Customers</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.sumBox} onPress={() => { setRole('staff_admin'); setPage(1); }}>
          <Text style={[styles.sumNum, { color: '#1D4ED8' }]}>{summary.adminUsers}</Text>
          <Text style={styles.sumLbl}>Admins</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.sumBox} onPress={() => { setRole('super_admin'); setPage(1); }}>
          <Text style={[styles.sumNum, { color: '#B45309' }]}>{summary.superAdminUsers}</Text>
          <Text style={styles.sumLbl}>Super Admins</Text>
        </TouchableOpacity>
      </View>

      <TextInput
        style={[staffStyles.input, { marginTop: 8 }]}
        placeholder="Search name, phone, email or employee ID…"
        placeholderTextColor={colors.textPlaceholder}
        value={search}
        onChangeText={(t) => { setSearch(t); setPage(1); }}
      />

      <View style={staffStyles.chipBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
          {ROLE_FILTERS.map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[staffStyles.chip, role === f.key && staffStyles.chipActive]}
              onPress={() => { setRole(f.key); setPage(1); }}
            >
              <Text style={[staffStyles.chipText, role === f.key && staffStyles.chipTextActive]}>{f.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading && users.length === 0 ? (
        <LoadingState text="Loading users…" />
      ) : users.length === 0 ? (
        <EmptyState icon="people-outline" title="No users found" subtitle="Adjust search or role filters." />
      ) : (
        users.map((u) => {
          const b = roleBadge(u.role);
          return (
            <View key={u.id} style={staffStyles.listCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.name}>{u.full_name} {u.employee_id ? `(${u.employee_id})` : ''}</Text>
                  <Text style={styles.meta}>+91 {u.phone} · {u.email}</Text>
                  <Text style={styles.meta}>
                    {u.role === 'user'
                      ? `Loan Applications: ${u.applications_count || 0}`
                      : `Assigned Leads: ${u.assigned_leads_count || 0}`} · Joined: {formatIST(u.created_at)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <View style={[styles.pill, { backgroundColor: b.bg }]}>
                    <Text style={[styles.pillTxt, { color: b.fg }]}>{b.label}</Text>
                  </View>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: u.is_active ? '#16A34A' : '#DC2626' }}>
                    {u.is_active ? 'ACTIVE' : 'INACTIVE'}
                  </Text>
                </View>
              </View>
            </View>
          );
        })
      )}

      {pagination.totalPages > 1 && (
        <View style={styles.pager}>
          <TouchableOpacity disabled={pagination.page <= 1} style={styles.pgBtn} onPress={() => setPage((p) => Math.max(1, p - 1))}>
            <Text style={styles.pgTxt}>Prev</Text>
          </TouchableOpacity>
          <Text style={styles.meta}>Page {pagination.page} / {pagination.totalPages}</Text>
          <TouchableOpacity disabled={pagination.page >= pagination.totalPages} style={styles.pgBtn} onPress={() => setPage((p) => p + 1)}>
            <Text style={styles.pgTxt}>Next</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  refBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderLight },
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  sumStrip: { flexDirection: 'row', gap: 8, marginTop: 8 },
  sumBox: { flex: 1, backgroundColor: colors.white, borderRadius: radii.md, padding: 10, alignItems: 'center', borderWidth: 1, borderColor: colors.borderLight },
  sumNum: { fontSize: 19, fontWeight: '900' },
  sumLbl: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, marginTop: 2 },
  name: { fontSize: 14.5, fontWeight: '800', color: colors.navy },
  meta: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillTxt: { fontSize: 10, fontWeight: '800' },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  pgBtn: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 7, borderRadius: radii.sm },
  pgTxt: { fontSize: 12, fontWeight: '700', color: colors.navy },
});

