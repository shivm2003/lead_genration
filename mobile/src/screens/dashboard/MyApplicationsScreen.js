import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import InfoBanner from '../../components/InfoBanner';
import OutlineButton from '../../components/OutlineButton';
import { useApplications } from '../../services/applicationsContext';
import { colors, gradients } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

function getAppStatusStyle(statusKey) {
  if (statusKey === 'review') {
    return { bg: '#E3F8EE', text: '#0A7A49', icon: 'hourglass-outline', iconColor: '#0A7A49' };
  }
  if (statusKey === 'approved') {
    return { bg: '#E5F2FF', text: '#0052CC', icon: 'checkmark-circle', iconColor: '#0057D9' };
  }
  if (statusKey === 'rejected') {
    return { bg: '#FDECEC', text: '#DC2626', icon: 'close-circle', iconColor: '#DC2626' };
  }
  return { bg: '#F1F5F9', text: '#334E73', icon: 'time-outline', iconColor: '#475569' };
}

export default function MyApplicationsScreen({ navigation }) {
  const { applications, referrals, loading, error, refresh } = useApplications();

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      refresh();
    });
    return unsubscribe;
  }, [navigation, refresh]);

  return (
    <ScreenShell hasTabBar>
      <BrandHeader
        showBack
        onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('HomeTab'))}
        showHome
        onHome={() => navigation.navigate('HomeTab')}
      />

      {/* Hero Title + Art */}
      <View style={styles.heroRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.titleNavy}>My</Text>
          <Text style={styles.titleTeal}>Applications</Text>
          <Text style={styles.subtitle}>Track your loan applications and referral leads here.</Text>
        </View>
        <Image
          source={require('../../../assets/illustrations/apps-art.png')}
          style={styles.heroImg}
          resizeMode="contain"
        />
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity onPress={refresh}>
            <Text style={styles.retryLink}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Blue-Header My Applications Card */}
      <View style={styles.sectionCard}>
        <TouchableOpacity activeOpacity={0.85} onPress={() => navigation.navigate('ApplyLoan')}>
          <LinearGradient colors={gradients.blueHeader} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cardHeader}>
            <Ionicons name="document-text" size={28} color={colors.white} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.cardHeaderTitle}>My Applications</Text>
              <Text style={styles.cardHeaderSub}>
                Track the status of your loan applications forwarded to our partner banks &amp; NBFCs.
              </Text>
            </View>
            <TouchableOpacity onPress={refresh} style={{ padding: 4 }}>
              <Ionicons name="refresh" size={20} color={colors.white} />
            </TouchableOpacity>
          </LinearGradient>
        </TouchableOpacity>

        <View style={styles.listBody}>
          {loading && applications.length === 0 ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator color={colors.bluePrimary} />
              <Text style={styles.emptyText}>Loading your applications…</Text>
            </View>
          ) : applications.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="document-outline" size={30} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No applications yet</Text>
              <Text style={styles.emptyText}>Submit a loan enquiry to track real-time progress here.</Text>
              <OutlineButton
                title="Apply for a Loan"
                height={38}
                style={{ marginTop: 10 }}
                onPress={() => navigation.navigate('ApplyLoan')}
              />
            </View>
          ) : (
            applications.map((app, idx) => {
              const st = getAppStatusStyle(app.statusKey);
              return (
                <TouchableOpacity
                  key={app.id}
                  style={[styles.row, idx > 0 && styles.rowBorder]}
                  activeOpacity={0.78}
                  onPress={() =>
                    navigation.navigate('EnquiryTracking', {
                      leadId: app.leadId,
                      refNo: app.id,
                      loanCategory: app.loanType,
                    })
                  }
                >
                  <View style={styles.iconCircle}>
                    <Ionicons name={app.icon} size={20} color={colors.bluePrimary} />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{app.loanType}</Text>
                    <Text style={styles.rowSub}>Ref. No. {app.id}</Text>
                  </View>

                  <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                    <Ionicons name={st.icon} size={12} color={st.iconColor} />
                    <Text style={[styles.statusText, { color: st.text }]}>{app.status}</Text>
                  </View>

                  <View style={styles.dateCol}>
                    <Text style={styles.dateText}>{app.date}</Text>
                    <Text style={styles.timeText}>{app.time}</Text>
                  </View>

                  <Ionicons name="chevron-forward" size={16} color={colors.bluePrimary} />
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </View>

      {/* Green-Header Referral Leads Card */}
      <View style={[styles.sectionCard, { marginTop: 14 }]}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => navigation.navigate('ReferralTab', { initialTab: 'loan' })}
        >
          <LinearGradient colors={gradients.tealHeader} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cardHeader}>
            <Ionicons name="people" size={28} color={colors.white} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.cardHeaderTitle}>Referral Leads</Text>
              <Text style={styles.cardHeaderSub}>Track your referred leads and their status.</Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color={colors.white} />
          </LinearGradient>
        </TouchableOpacity>

        <View style={styles.listBody}>
          {referrals.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="people-outline" size={30} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No referral leads yet</Text>
              <Text style={styles.emptyText}>Refer friends for a loan and earn up to 1% payout on conversion.</Text>
              <OutlineButton
                title="Refer a Loan"
                height={38}
                style={{ marginTop: 10 }}
                borderColor={colors.tealPrimary}
                textColor={colors.tealPrimary}
                onPress={() => navigation.navigate('ReferralTab', { initialTab: 'loan' })}
              />
            </View>
          ) : (
            referrals.map((ref, idx) => {
              const isConverted = ref.status === 'Converted';
              return (
                <TouchableOpacity
                  key={ref.id}
                  style={[styles.row, idx > 0 && styles.rowBorder]}
                  activeOpacity={0.78}
                  onPress={() => navigation.navigate('ReferralTab', { initialTab: 'loan' })}
                >
                  <View style={styles.iconCircle}>
                    <Ionicons name="person" size={20} color={colors.bluePrimary} />
                  </View>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{ref.name}</Text>
                    <Text style={styles.rowSub}>
                      Loan Type: {ref.loanType} | Amount: {ref.amount}
                    </Text>
                  </View>

                  <View style={{ alignItems: 'flex-end', marginRight: 4 }}>
                    <View style={[styles.statusPill, { backgroundColor: isConverted ? '#E3F8EE' : '#E5F2FF' }]}>
                      <Ionicons
                        name={isConverted ? 'checkmark-circle' : 'time-outline'}
                        size={12}
                        color={isConverted ? '#0A7A49' : '#0052CC'}
                      />
                      <Text style={[styles.statusText, { color: isConverted ? '#0A7A49' : '#0052CC' }]}>
                        {ref.status}
                      </Text>
                    </View>
                    {ref.payoutNote ? (
                      <Text style={styles.payoutText}>{ref.payoutNote}</Text>
                    ) : null}
                  </View>

                  <Ionicons name="chevron-forward" size={16} color={colors.bluePrimary} />
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </View>

      <InfoBanner
        text="Keep referring and help more people get their dream loan!"
        tone="blue"
        style={{ marginTop: 14 }}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 10 },
  titleNavy: { fontSize: 30, fontWeight: '800', color: colors.navy, lineHeight: 33 },
  titleTeal: { fontSize: 30, fontWeight: '800', color: colors.tealPrimary, lineHeight: 34 },
  subtitle: { fontSize: 13.5, fontWeight: '500', color: colors.textSecondary, marginTop: 5, lineHeight: 19 },
  heroImg: { width: 136, height: 112 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.dangerTint,
    borderColor: colors.dangerBorder,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10,
  },
  errorText: { flex: 1, fontSize: 12, color: colors.danger, fontWeight: '600', marginRight: 8 },
  retryLink: { fontSize: 12.5, color: colors.bluePrimary, fontWeight: '800' },
  sectionCard: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: 'hidden',
    ...shadows.card,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  cardHeaderTitle: { color: colors.white, fontSize: 18, fontWeight: '800' },
  cardHeaderSub: { color: 'rgba(255,255,255,0.9)', fontSize: 11.5, marginTop: 2, lineHeight: 15 },
  listBody: { paddingHorizontal: 12, paddingVertical: 6 },
  emptyBox: { alignItems: 'center', paddingVertical: 20, paddingHorizontal: 12, gap: 4 },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: colors.navy, marginTop: 4 },
  emptyText: { fontSize: 12, color: colors.textSecondary, textAlign: 'center', lineHeight: 17 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 8 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.borderLight },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowTitle: { fontSize: 13.2, fontWeight: '800', color: colors.navy },
  rowSub: { fontSize: 10.2, color: colors.textSecondary, marginTop: 2 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: radii.pill,
    flexShrink: 0,
  },
  statusText: { fontSize: 9.8, fontWeight: '700' },
  dateCol: { borderLeftWidth: 1, borderLeftColor: colors.borderLight, paddingLeft: 6, alignItems: 'flex-end', flexShrink: 0 },
  dateText: { fontSize: 9.5, fontWeight: '600', color: colors.navy },
  timeText: { fontSize: 9, color: colors.textSecondary, marginTop: 1 },
  payoutText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: colors.greenText,
    textAlign: 'center',
    marginTop: 3,
    lineHeight: 12,
  },
});
