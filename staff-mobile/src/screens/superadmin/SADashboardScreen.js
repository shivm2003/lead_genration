import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, Modal, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform, StyleSheet, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { LoadingOverlay } from '../../components/AnimatedLoader';
import { useToast } from '../../components/ToastProvider';
import {
  KpiCard,
  SectionCard,
  SimpleBarChart,
  ActivityDot,
  LoadingState,
  formatIST,
  staffStyles,
} from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const DATE_RANGES = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: '7d', label: 'Last 7 Days' },
  { key: '30d', label: 'Last 30 Days' },
  { key: 'custom', label: 'Custom Range' },
];

export default function SADashboardScreen({ navigation }) {
  const { token, user } = useStaffAuth();
  const toast = useToast();
  const [range, setRange] = useState('30d');
  const [customModal, setCustomModal] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [data, setData] = useState(null);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [alertModal, setAlertModal] = useState(false);
  const [alertTitle, setAlertTitle] = useState('');
  const [alertBody, setAlertBody] = useState('');
  const [sendingAlert, setSendingAlert] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const q = range === 'custom' && dateFrom && dateTo ? { range: 'custom', dateFrom, dateTo } : { range };
      const [an, act] = await Promise.all([
        staffApi.getSuperAdminAnalytics(token, q),
        staffApi.getActivityMonitor(token),
      ]);
      setData(an);
      setActivity(act.admins || []);
    } catch (err) {
      Alert.alert('Dashboard Error', err.message || 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [token, range, dateFrom, dateTo]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 20000);
    return () => clearInterval(timer);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const k = data?.kpis || {};
  const userCounts = data?.userCounts || { totalUsers: 0, customerUsers: 0, adminUsers: 0, superAdminUsers: 0 };
  const customerCallbacks = data?.customerCallbacks || [];
  const funnel = data?.funnel || { assigned: 0, called: 0, interested: 0, converted: 0 };
  const dailyTarget = k.dailyCallTarget || 50;

  const sendBroadcast = async () => {
    if (!alertTitle.trim() || !alertBody.trim()) {
      toast.show('Enter alert title and message', 'error');
      return;
    }
    setSendingAlert(true);
    try {
      const res = await staffApi.broadcastAlert(token, { title: alertTitle.trim(), body: alertBody.trim() });
      setAlertModal(false);
      setAlertTitle('');
      setAlertBody('');
      toast.show(`Alert sent to ${res.recipientCount} admin(s)`, 'success');
    } catch (err) {
      toast.show(err.message, 'error');
    } finally {
      setSendingAlert(false);
    }
  };
  const statusBars = (data?.statusDistribution || []).slice(0, 6).map((s) => ({
    label: s.status,
    value: s.count,
    color: s.status === 'converted' || s.status === 'lead' ? '#16A34A' : colors.bluePrimary,
  }));
  const adminBars = (data?.adminComparison || []).slice(0, 6).map((a) => ({
    label: String(a.full_name || 'A').split(' ')[0],
    value: a.assigned,
    color: colors.tealPrimary,
  }));
  const callBars = (data?.dailyCalls || []).slice(-6).map((c) => ({
    label: String(c.day || '').slice(5, 10),
    value: c.count,
    color: '#6D28D9',
  }));
  const allocBars = (data?.dailyAllocation || []).slice(-6).map((c) => ({
    label: String(c.day || '').slice(5, 10),
    value: c.count,
    color: '#0284C7',
  }));
  const convBars = (data?.conversionTrend || []).slice(-6).map((c) => ({
    label: String(c.day || '').slice(5, 10),
    value: c.count,
    color: '#16A34A',
  }));
  const fu = data?.followUpCompletion || { completed: 0, upcoming: 0, overdue: 0 };
  const fuBars = [
    { label: 'Done', value: fu.completed, color: '#16A34A' },
    { label: 'Queue', value: fu.upcoming, color: colors.bluePrimary },
    { label: 'Overdue', value: fu.overdue, color: '#DC2626' },
  ];
  const ageingBars = (data?.leadAgeing || []).map((a) => ({
    label: a.label,
    value: a.value,
    color: a.label === '15+d' ? '#DC2626' : '#D97706',
  }));

  return (
    <ScreenShell hasTabBar>
      <BrandHeader
        rightSlot={
          <TouchableOpacity style={styles.refreshBtn} onPress={load}>
            <Ionicons name="refresh" size={18} color={colors.bluePrimary} />
          </TouchableOpacity>
        }
      />

      <View style={styles.hero}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>SUPER ADMIN CONTROL CENTER</Text>
          <Text style={styles.title}>{user?.fullName || 'Super Admin'}</Text>
          <Text style={styles.sub}>Live lead operations, staff activity &amp; conversions</Text>
        </View>
        <View style={styles.roleBadge}>
          <Text style={styles.roleBadgeTxt}>SUPER ADMIN</Text>
        </View>
      </View>

      <View style={staffStyles.chipBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, alignItems: 'center' }}>
          {DATE_RANGES.map((r) => (
            <TouchableOpacity
              key={r.key}
              style={[staffStyles.chip, range === r.key && staffStyles.chipActive]}
              onPress={() => {
                if (r.key === 'custom') setCustomModal(true);
                else setRange(r.key);
              }}
            >
              <Text style={[staffStyles.chipText, range === r.key && staffStyles.chipTextActive]}>{r.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading && !data ? (
        <LoadingState text="Loading live metrics…" />
      ) : (
        <>
          <View style={staffStyles.grid2}>
            <KpiCard label="Total Leads" value={k.totalLeads} icon="layers" accent={colors.navy} onPress={() => navigation.navigate('SALeadsTab')} />
            <KpiCard label="New Leads" value={k.newLeads} icon="sparkles" accent={colors.bluePrimary} />
            <KpiCard label="Assigned Leads" value={k.assignedLeads} icon="person-add" accent={colors.tealPrimary} />
            <KpiCard label="Unassigned Leads" value={k.unassignedLeads} icon="alert-circle" accent="#D97706" onPress={() => navigation.navigate('SAAssignTab')} />
            <KpiCard label="Active Admins" value={k.activeAdmins} icon="people" accent="#16A34A" onPress={() => navigation.navigate('SAMonitorTab')} />
            <KpiCard label="Inactive Admins" value={k.inactiveAdmins} icon="person-remove" accent="#DC2626" />
            <KpiCard label="Calls Initiated Today" value={k.callsInitiatedToday} icon="call" accent="#6D28D9" onPress={() => navigation.navigate('SACallAudit')} />
            <KpiCard label="Customer Callbacks" value={k.customerCallbacksCount} icon="phone-portrait" accent="#E11D48" onPress={() => navigation.navigate('SALeadsTab')} />
            <KpiCard label="WA Shares Today" value={k.waSharesToday} icon="logo-whatsapp" accent="#12B76A" onPress={() => navigation.navigate('SAWhatsAppActivity')} />
            <KpiCard label="Docs to Verify" value={k.docsAwaitingVerification} icon="document-attach" accent="#0284C7" onPress={() => navigation.navigate('SADocuments')} />
            <KpiCard label="Follow-ups Due Today" value={k.followUpsDueToday} icon="alarm" accent="#EA580C" onPress={() => navigation.navigate('SAFollowUps')} />
            <KpiCard label="Interested Leads" value={k.interestedLeads} icon="thumbs-up" accent="#0E7490" />
            <KpiCard label="Converted Leads" value={k.convertedLeads} icon="trophy" accent="#15803D" />
          </View>

          <SectionCard
            title={`Users Overview (${userCounts.totalUsers})`}
            subtitle="Tap any role to open Users Directory"
            right={
              <TouchableOpacity onPress={() => navigation.navigate('SAUsersDirectory')}>
                <Text style={styles.linkTxt}>View All</Text>
              </TouchableOpacity>
            }
          >
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              <TouchableOpacity style={styles.userRoleBox} onPress={() => navigation.navigate('SAUsersDirectory', { initialRole: 'user' })}>
                <Text style={[styles.userRoleNum, { color: '#166534' }]}>{userCounts.customerUsers}</Text>
                <Text style={styles.userRoleLbl}>Customers</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.userRoleBox} onPress={() => navigation.navigate('SAUsersDirectory', { initialRole: 'staff_admin' })}>
                <Text style={[styles.userRoleNum, { color: '#1D4ED8' }]}>{userCounts.adminUsers}</Text>
                <Text style={styles.userRoleLbl}>Admins</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.userRoleBox} onPress={() => navigation.navigate('SAUsersDirectory', { initialRole: 'super_admin' })}>
                <Text style={[styles.userRoleNum, { color: '#B45309' }]}>{userCounts.superAdminUsers}</Text>
                <Text style={styles.userRoleLbl}>Super Admins</Text>
              </TouchableOpacity>
            </View>
          </SectionCard>

          <SectionCard
            title={`Customer App Enquiries & Callbacks (${customerCallbacks.length})`}
            subtitle="Direct enquiries & callback requests — tap to view or assign"
          >
            {customerCallbacks.length === 0 ? (
              <Text style={styles.actMeta}>No customer app callback requests yet.</Text>
            ) : (
              customerCallbacks.slice(0, 6).map((cb) => (
                <View key={cb.id} style={styles.actRow}>
                  <TouchableOpacity style={{ flex: 1, paddingRight: 8 }} onPress={() => navigation.navigate('AdminLeadDetails', { leadId: cb.id })}>
                    <Text style={styles.actName}>#{cb.id} · {cb.fullName} (+91 {cb.phone})</Text>
                    <Text style={styles.actMeta}>
                      {cb.loanType} · {cb.callbackRequested ? `Callback: ${cb.callbackSlot || 'Anytime'}` : 'Direct App Enquiry'}
                    </Text>
                    <Text style={styles.actMeta}>
                      Assigned: <Text style={{ fontWeight: '800', color: colors.navy }}>{cb.assignedAdminName || 'Unassigned'}</Text>
                      {cb.callbackNote ? ` · "${cb.callbackNote}"` : ''}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={{ backgroundColor: colors.blueTint, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radii.sm }}
                    onPress={() => navigation.navigate('SAIndividualAssign', { lead: cb })}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: colors.bluePrimary }}>
                      {cb.assignedAdminId ? 'Reassign' : 'Assign'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </SectionCard>

          <SectionCard title="Team Conversion Funnel" subtitle={`Daily Call Target: ${dailyTarget} calls / admin`}>
            {[
              { label: 'Assigned Leads', val: funnel.assigned, color: colors.navy },
              { label: 'Leads Called', val: funnel.called, color: '#6D28D9' },
              { label: 'Interested', val: funnel.interested, color: '#0E7490' },
              { label: 'Converted', val: funnel.converted, color: '#16A34A' },
            ].map((step) => {
              const pct = funnel.assigned > 0 ? Math.round((step.val / funnel.assigned) * 100) : 0;
              return (
                <View key={step.label} style={{ marginTop: 8 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={styles.actMeta}>{step.label}</Text>
                    <Text style={[styles.actMeta, { fontWeight: '800', color: colors.navy }]}>{step.val} ({pct}%)</Text>
                  </View>
                  <View style={styles.progTrack}>
                    <View style={[styles.progFill, { width: `${Math.min(100, pct)}%`, backgroundColor: step.color }]} />
                  </View>
                </View>
              );
            })}
          </SectionCard>

          <Text style={[staffStyles.disclaimer, { marginTop: 10 }]}>
            ℹ️ Call initiation counts reflect mobile dialler launches (tel:) only — not verified connected calls or duration.
          </Text>

          <SectionCard title="Lead Status Distribution" subtitle="Current breakdown across calling database">
            <SimpleBarChart data={statusBars} color={colors.bluePrimary} />
          </SectionCard>

          <SectionCard title="Admin-wise Lead Distribution" subtitle="Active workload per employee">
            <SimpleBarChart data={adminBars} color={colors.tealPrimary} />
          </SectionCard>

          <SectionCard title="Daily Calls Initiated" subtitle="Selected date range">
            <SimpleBarChart data={callBars} color="#6D28D9" />
          </SectionCard>

          <SectionCard title="Daily Lead Allocation" subtitle="Assigned per day">
            <SimpleBarChart data={allocBars} color="#0284C7" />
          </SectionCard>

          <SectionCard title="Conversion Trend" subtitle="Converted leads per day">
            <SimpleBarChart data={convBars} color="#16A34A" />
          </SectionCard>

          <SectionCard title="Follow-Up Completion" subtitle="Completed vs upcoming vs overdue">
            <SimpleBarChart data={fuBars} />
          </SectionCard>

          <SectionCard title="Active Lead Ageing" subtitle="Days since import on open leads">
            <SimpleBarChart data={ageingBars} />
          </SectionCard>

          <SectionCard
            title="Live Admin Activity"
            subtitle="Auto-refreshes every 20s"
            right={
              <TouchableOpacity onPress={() => navigation.navigate('SAMonitorTab')}>
                <Text style={styles.linkTxt}>View All</Text>
              </TouchableOpacity>
            }
          >
            {activity.slice(0, 6).map((a) => (
              <View key={a.id} style={styles.actRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.actName}>{a.fullName} {a.employeeId ? `(${a.employeeId})` : ''}</Text>
                  <Text style={styles.actMeta}>
                    {a.assignedLeads} leads · {a.callsToday}/{dailyTarget} calls · {a.queueRemaining ?? 0} in queue · Last: {formatIST(a.lastActiveAt)}
                  </Text>
                </View>
                <ActivityDot status={a.status} />
              </View>
            ))}
          </SectionCard>

          <View style={styles.quickGrid}>
            <TouchableOpacity style={styles.quickBtn} onPress={() => navigation.navigate('SAExcelImport')}>
              <Ionicons name="cloud-upload" size={20} color={colors.bluePrimary} />
              <Text style={styles.quickTxt}>Upload Excel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickBtn} onPress={() => navigation.navigate('SAAdmins')}>
              <Ionicons name="people-circle" size={20} color={colors.tealPrimary} />
              <Text style={styles.quickTxt}>Manage Admins</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickBtn} onPress={() => navigation.navigate('SAWhatsAppTemplates')}>
              <Ionicons name="logo-whatsapp" size={20} color="#12B76A" />
              <Text style={styles.quickTxt}>WA Templates</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickBtn} onPress={() => navigation.navigate('SAAnalytics')}>
              <Ionicons name="bar-chart" size={20} color="#6D28D9" />
              <Text style={styles.quickTxt}>Analytics</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickBtn} onPress={() => navigation.navigate('SADocuments')}>
              <Ionicons name="document-attach" size={20} color="#0284C7" />
              <Text style={styles.quickTxt}>Verify Docs</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickBtn} onPress={() => setAlertModal(true)}>
              <Ionicons name="megaphone" size={20} color="#DC2626" />
              <Text style={styles.quickTxt}>Send Alert</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      <Modal visible={customModal} transparent animationType="fade" onRequestClose={() => setCustomModal(false)}>
        <View style={staffStyles.modalBg}>
          <View style={staffStyles.modalSheet}>
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>Custom Date Range</Text>
              <TouchableOpacity onPress={() => setCustomModal(false)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <Text style={staffStyles.label}>From Date (YYYY-MM-DD)</Text>
            <TextInput style={staffStyles.input} value={dateFrom} onChangeText={setDateFrom} placeholder="2026-12-01" />
            <Text style={staffStyles.label}>To Date (YYYY-MM-DD)</Text>
            <TextInput style={staffStyles.input} value={dateTo} onChangeText={setDateTo} placeholder="2026-12-25" />
            <GradientButton
              title="Apply Range"
              height={44}
              style={{ marginTop: 12 }}
              onPress={() => {
                if (!/^\d{4}-\d{2}-\d{2}$/.test(dateFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
                  toast.show('Use YYYY-MM-DD format for both dates', 'error');
                  return;
                }
                setRange('custom');
                setCustomModal(false);
                toast.show(`Filtered: ${dateFrom} to ${dateTo}`, 'success');
              }}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={alertModal} transparent animationType="slide" onRequestClose={() => setAlertModal(false)}>
        <KeyboardAvoidingView style={staffStyles.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView style={staffStyles.modalSheet} keyboardShouldPersistTaps="handled">
            <View style={staffStyles.modalHead}>
              <Text style={staffStyles.modalTitle}>Broadcast Alert to Admins</Text>
              <TouchableOpacity onPress={() => setAlertModal(false)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <Text style={staffStyles.label}>Alert Title</Text>
            <TextInput style={staffStyles.input} value={alertTitle} onChangeText={setAlertTitle} placeholder="e.g. Urgent: Clear overdue follow-ups by 5 PM" />
            <Text style={staffStyles.label}>Message</Text>
            <TextInput style={[staffStyles.input, staffStyles.textarea]} multiline value={alertBody} onChangeText={setAlertBody} placeholder="Write announcement for all active Admins…" />
            <GradientButton title="Send Broadcast Alert" onPress={sendBroadcast} height={46} style={{ marginTop: 12, marginBottom: 14 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
      <LoadingOverlay visible={sendingAlert} text="Sending alert to Admins…" />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  refreshBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderLight },
  hero: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EAF3FF', borderRadius: radii.xl, padding: 14, borderWidth: 1, borderColor: colors.borderLight, marginTop: 4 },
  eyebrow: { fontSize: 10, fontWeight: '800', color: colors.tealPrimary, letterSpacing: 0.7 },
  title: { fontSize: 20, fontWeight: '900', color: colors.navy, marginTop: 1 },
  sub: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
  roleBadge: { backgroundColor: colors.navy, paddingHorizontal: 9, paddingVertical: 5, borderRadius: radii.pill },
  roleBadgeTxt: { fontSize: 9.5, fontWeight: '800', color: colors.white, letterSpacing: 0.5 },
  linkTxt: { fontSize: 12, fontWeight: '800', color: colors.bluePrimary },
  actRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  actName: { fontSize: 13.5, fontWeight: '800', color: colors.navy },
  actMeta: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12, marginBottom: 16 },
  quickBtn: { width: '48.5%', backgroundColor: colors.white, borderRadius: radii.md, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.borderLight },
  quickTxt: { fontSize: 12.5, fontWeight: '800', color: colors.navy },
  progTrack: { height: 7, backgroundColor: '#E2E8F0', borderRadius: 999, overflow: 'hidden', marginTop: 4 },
  progFill: { height: '100%', backgroundColor: colors.bluePrimary, borderRadius: 999 },
  userRoleBox: { flex: 1, backgroundColor: '#F8FAFC', borderRadius: radii.md, padding: 10, alignItems: 'center', borderWidth: 1, borderColor: colors.borderLight },
  userRoleNum: { fontSize: 20, fontWeight: '900' },
  userRoleLbl: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, marginTop: 2 },
});

