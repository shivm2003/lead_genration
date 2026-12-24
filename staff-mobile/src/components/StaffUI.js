import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { radii, shadows } from '../theme/spacing';

export function formatIST(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return `${new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(d)} IST`;
}

export function formatINR(val) {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return '—';
  return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(num)}`;
}

export const STATUS_COLORS = {
  new: { bg: '#EFF6FF', fg: '#1D4ED8', label: 'New' },
  pending: { bg: '#FFFBEB', fg: '#B45309', label: 'Pending' },
  no_answer: { bg: '#F1F5F9', fg: '#475569', label: 'No Answer' },
  interested: { bg: '#ECFEFF', fg: '#0E7490', label: 'Interested' },
  follow_up: { bg: '#F5F3FF', fg: '#6D28D9', label: 'Follow-Up' },
  not_interested: { bg: '#F1F5F9', fg: '#64748B', label: 'Not Interested' },
  converted: { bg: '#DCFCE7', fg: '#166534', label: 'Converted' },
  lead: { bg: '#DCFCE7', fg: '#166534', label: 'Converted' },
  invalid: { bg: '#FEF3C7', fg: '#92400E', label: 'Invalid' },
  do_not_contact: { bg: '#FEE2E2', fg: '#991B1B', label: 'Do Not Contact' },
  rejected: { bg: '#FEE2E2', fg: '#B91C1C', label: 'Rejected' },
};

export function KpiCard({ label, value, icon, accent = colors.bluePrimary, onPress }) {
  const content = (
    <View style={styles.kpiCard}>
      <View style={[styles.kpiIcon, { backgroundColor: `${accent}18` }]}>
        <Ionicons name={icon} size={18} color={accent} />
      </View>
      <Text style={[styles.kpiVal, { color: accent }]}>{value ?? 0}</Text>
      <Text style={styles.kpiLbl} numberOfLines={2}>{label}</Text>
    </View>
  );
  if (onPress) return <TouchableOpacity style={{ flex: 1, minWidth: '46%' }} onPress={onPress} activeOpacity={0.8}>{content}</TouchableOpacity>;
  return <View style={{ flex: 1, minWidth: '46%' }}>{content}</View>;
}

export function StatusPill({ status }) {
  const s = STATUS_COLORS[String(status || 'new').toLowerCase()] || STATUS_COLORS.new;
  return (
    <View style={[styles.pill, { backgroundColor: s.bg }]}>
      <Text style={[styles.pillText, { color: s.fg }]}>{s.label}</Text>
    </View>
  );
}

export function ActivityDot({ status }) {
  const map = {
    active: { color: '#16A34A', label: 'Active' },
    recently_inactive: { color: '#EA580C', label: 'Recently Inactive' },
    offline: { color: '#94A3B8', label: 'Offline' },
  };
  const info = map[status] || map.offline;
  return (
    <View style={styles.dotRow}>
      <View style={[styles.dot, { backgroundColor: info.color }]} />
      <Text style={[styles.dotLabel, { color: info.color }]}>{info.label}</Text>
    </View>
  );
}

export function SectionCard({ title, subtitle, right, children, style }) {
  return (
    <View style={[styles.sectionCard, style]}>
      {(title || right) && (
        <View style={styles.sectionHead}>
          <View style={{ flex: 1 }}>
            {title && <Text style={styles.sectionTitle}>{title}</Text>}
            {subtitle && <Text style={styles.sectionSub}>{subtitle}</Text>}
          </View>
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

export function SimpleBarChart({ data = [], height = 140, color = colors.bluePrimary }) {
  if (!data || data.length === 0) {
    return <Text style={styles.emptyTxt}>No data yet for selected range.</Text>;
  }
  const maxVal = Math.max(1, ...data.map((d) => Number(d.value) || 0));
  const width = 320;
  const barW = Math.max(14, Math.min(34, (width - 20) / data.length - 8));
  const gap = (width - barW * data.length) / (data.length + 1);

  return (
    <View style={{ alignItems: 'center', marginTop: 6 }}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`}>
        {data.map((item, idx) => {
          const val = Number(item.value) || 0;
          const barH = Math.max(4, (val / maxVal) * (height - 40));
          const x = gap + idx * (barW + gap);
          const y = height - 24 - barH;
          return (
            <React.Fragment key={`${item.label}-${idx}`}>
              <Rect x={x} y={y} width={barW} height={barH} rx={5} fill={item.color || color} />
              <SvgText x={x + barW / 2} y={y - 4} fontSize="9.5" fontWeight="700" fill={colors.navy} textAnchor="middle">
                {val}
              </SvgText>
              <SvgText x={x + barW / 2} y={height - 8} fontSize="8.5" fontWeight="600" fill={colors.textSecondary} textAnchor="middle">
                {String(item.label || '').slice(0, 7)}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

export function LoadingState({ text = 'Loading…' }) {
  return (
    <View style={styles.centerBox}>
      <ActivityIndicator size="large" color={colors.bluePrimary} />
      <Text style={styles.loadingTxt}>{text}</Text>
    </View>
  );
}

export function EmptyState({ icon = 'folder-open-outline', title, subtitle }) {
  return (
    <View style={styles.emptyBox}>
      <Ionicons name={icon} size={34} color={colors.textMuted} />
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySub}>{subtitle}</Text> : null}
    </View>
  );
}

export const staffStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  input: {
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 13.5,
    color: colors.navy,
  },
  textarea: { height: 84, paddingTop: 10, textAlignVertical: 'top' },
  chipBar: { height: 40, marginVertical: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  chipTextActive: { color: colors.white },
  listCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 12,
    marginBottom: 9,
    ...shadows.soft,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  actionTxt: { fontSize: 12, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '800', color: colors.navy, marginTop: 10, marginBottom: 4 },
  modalBg: { flex: 1, backgroundColor: 'rgba(11,34,83,0.5)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    maxHeight: '88%',
  },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.navy },
  disclaimer: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 9,
    fontSize: 11,
    color: '#92400E',
    marginBottom: 8,
  },
});

const styles = StyleSheet.create({
  kpiCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 12,
    ...shadows.soft,
  },
  kpiIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  kpiVal: { fontSize: 22, fontWeight: '900', lineHeight: 25 },
  kpiLbl: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, marginTop: 2 },
  pill: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: radii.pill, alignSelf: 'flex-start' },
  pillText: { fontSize: 10.5, fontWeight: '800' },
  dotRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotLabel: { fontSize: 11, fontWeight: '800' },
  sectionCard: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 14,
    marginTop: 10,
    ...shadows.soft,
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.navy },
  sectionSub: { fontSize: 11.5, color: colors.textMuted, marginTop: 1 },
  emptyTxt: { fontSize: 12, color: colors.textMuted, textAlign: 'center', paddingVertical: 14 },
  centerBox: { paddingVertical: 36, alignItems: 'center', gap: 8 },
  loadingTxt: { fontSize: 12.5, fontWeight: '600', color: colors.textSecondary },
  emptyBox: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 26,
    alignItems: 'center',
    marginTop: 12,
  },
  emptyTitle: { fontSize: 14.5, fontWeight: '800', color: colors.navy, marginTop: 8 },
  emptySub: { fontSize: 12, color: colors.textMuted, marginTop: 4, textAlign: 'center' },
});

