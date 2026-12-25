import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import { BrandLogoRow } from '../../components/BrandHeader';
import {
  QuickEmiIcon,
  QuickEligibilityIcon,
  QuickApplyIcon,
  QuickSupportIcon,
  ClipboardCheckBadge,
} from '../../components/BrandMarks';
import TrustStrip from '../../components/TrustStrip';
import { HOME_CATEGORIES } from '../../data/staticData';
import { api } from '../../services/api';
import { useAuth } from '../../services/authContext';
import { loadLoanDraft } from '../../services/loanDraftStorage';
import { colors, gradients } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

export default function HomeScreen({ navigation }) {
  const { token } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [draft, setDraft] = useState(null);

  useFocusEffect(
    useCallback(() => {
      loadLoanDraft().then(setDraft).catch(() => {});
      if (token) {
        api.getNotifications(token).then((r) => setUnreadCount(Number(r.unreadCount || 0))).catch(() => {});
      }
    }, [token])
  );
  const quickActions = [
    {
      key: 'emi',
      label: 'EMI\nCalculator',
      icon: <QuickEmiIcon size={36} />,
      onPress: () => navigation.navigate('CalculatorTab'),
    },
    {
      key: 'elig',
      label: 'Eligibility\nCalculator',
      icon: <QuickEligibilityIcon size={36} />,
      onPress: () => navigation.navigate('EligibilityCalculator'),
    },
    {
      key: 'apply',
      label: 'Apply\nfor Loan',
      icon: <QuickApplyIcon size={36} />,
      onPress: () => navigation.navigate('ApplyLoan'),
    },
    {
      key: 'support',
      label: 'Get Help &\nSupport',
      icon: <QuickSupportIcon size={36} />,
      onPress: () => navigation.navigate('HelpSupport'),
    },
  ];

  return (
    <ScreenShell hasTabBar>
      {/* Top Bar: Logo + Bell (red dot) + Profile icon */}
      <View style={styles.header}>
        <BrandLogoRow compact />
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.iconCircle}
            onPress={() => navigation.navigate('CustomerNotifications')}
            activeOpacity={0.75}
          >
            <Ionicons name="notifications-outline" size={22} color={colors.navy} />
            {unreadCount > 0 && <View style={styles.redDot} />}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.iconCircle, styles.avatarCircle]}
            onPress={() => navigation.navigate('Profile')}
            activeOpacity={0.75}
          >
            <Ionicons name="person" size={20} color={colors.navy} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Hero Banner with seamless left-to-right fade over scenic couple image */}
      <LinearGradient
        colors={gradients.bannerHero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCard}
      >
        <Image
          source={require('../../../assets/illustrations/home-hero-couple.png')}
          style={styles.heroBgImg}
          resizeMode="cover"
        />
        <LinearGradient
          colors={['rgba(232,244,255,0.96)', 'rgba(232,244,255,0.88)', 'rgba(232,244,255,0.08)']}
          locations={[0, 0.42, 0.72]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.heroOverlay}
        >
          <View style={styles.heroTextCol}>
            <Text style={styles.heroTitle}>Turn Your Dreams</Text>
            <Text style={styles.heroTitle}>
              into <Text style={styles.heroTeal}>Reality</Text>
            </Text>
            <Text style={styles.heroSub}>
              Get the right loan for your needs, with easy EMI options.
            </Text>
            <TouchableOpacity
              style={styles.exploreBtn}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('OffersTab')}
            >
              <Text style={styles.exploreBtnText}>Explore Loans</Text>
              <Ionicons name="arrow-forward" size={16} color={colors.white} />
            </TouchableOpacity>
          </View>
        </LinearGradient>
      </LinearGradient>

      {/* Quick Actions */}
      {draft && (
        <TouchableOpacity
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: '#FFFBEB',
            borderColor: '#FDE68A',
            borderWidth: 1,
            borderRadius: radii.lg,
            padding: 12,
            marginTop: 12,
            gap: 10,
          }}
          onPress={() => navigation.navigate('ApplyLoan', { draft })}
          activeOpacity={0.85}
        >
          <Ionicons name="document-text" size={24} color="#B45309" />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.navy }}>Resume Incomplete Application</Text>
            <Text style={{ fontSize: 11.5, color: colors.textSecondary }}>{draft.loanType || 'Loan'} · Tap to continue where you left off</Text>
          </View>
          <Ionicons name="arrow-forward-circle" size={22} color="#B45309" />
        </TouchableOpacity>
      )}
      <TouchableOpacity
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: '#ECFDF5',
          borderColor: '#A7F3D0',
          borderWidth: 1,
          borderRadius: radii.lg,
          padding: 12,
          marginTop: 10,
          gap: 10,
        }}
        onPress={() => navigation.navigate('LoanReadiness')}
        activeOpacity={0.85}
      >
        <Ionicons name="speedometer" size={24} color="#0A7A49" />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#065F46' }}>Check Loan Readiness Score</Text>
          <Text style={{ fontSize: 11.5, color: '#047857' }}>Quick 5-point self-check before you apply</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#065F46" />
      </TouchableOpacity>

      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Quick Actions</Text>
        <TouchableOpacity
          style={styles.viewAllBtn}
          onPress={() => navigation.navigate('ApplyLoan')}
        >
          <Text style={styles.viewAllText}>View All</Text>
          <Ionicons name="arrow-forward" size={15} color={colors.bluePrimary} />
        </TouchableOpacity>
      </View>

      <View style={styles.grid4}>
        {quickActions.map((act) => (
          <TouchableOpacity
            key={act.key}
            style={styles.actionTile}
            activeOpacity={0.8}
            onPress={act.onPress}
          >
            <View style={styles.actionIconWrap}>{act.icon}</View>
            <Text style={styles.actionLabel}>{act.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Loan Calculator Promo Banner */}
      <LinearGradient
        colors={gradients.bannerTeal}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0.6 }}
        style={styles.calcBanner}
      >
        <View style={{ flex: 1, paddingRight: 6 }}>
          <Text style={styles.calcTitle}>Loan Calculator</Text>
          <Text style={styles.calcSub}>Calculate your monthly EMI in seconds</Text>
          <TouchableOpacity
            style={styles.calcBtn}
            activeOpacity={0.82}
            onPress={() => navigation.navigate('CalculatorTab')}
          >
            <Text style={styles.calcBtnText}>Calculate Now</Text>
            <Ionicons name="arrow-forward" size={15} color={colors.bluePrimary} />
          </TouchableOpacity>
        </View>
        <Image
          source={require('../../../assets/illustrations/home-calc-art.png')}
          style={styles.calcImg}
          resizeMode="contain"
        />
      </LinearGradient>

      {/* Popular Loan Categories */}
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>Popular Loan Categories</Text>
        <TouchableOpacity
          style={styles.viewAllBtn}
          onPress={() => navigation.navigate('ApplyLoan')}
        >
          <Text style={styles.viewAllText}>View All</Text>
          <Ionicons name="arrow-forward" size={15} color={colors.bluePrimary} />
        </TouchableOpacity>
      </View>

      <View style={styles.grid4}>
        {HOME_CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat.key}
            style={[styles.catTile, { backgroundColor: cat.bg }]}
            activeOpacity={0.82}
            onPress={() => navigation.navigate('ApplyLoan', { preselectedLoan: cat.key })}
          >
            <Ionicons name={cat.icon} size={30} color={cat.color} />
            <Text style={styles.catLabel}>{cat.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Your Applications Card */}
      <TouchableOpacity
        style={styles.appsCard}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('ApplicationsTab')}
      >
        <ClipboardCheckBadge size={42} />
        <View style={{ flex: 1 }}>
          <Text style={styles.appsTitle}>Your Applications</Text>
          <Text style={styles.appsSub}>Track your loan application status</Text>
        </View>
        <View style={styles.viewStatusBtn}>
          <Text style={styles.viewStatusText}>View Status</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.bluePrimary} />
        </View>
      </TouchableOpacity>

      {/* Trust Strip */}
      <TrustStrip bg={colors.blueTint} style={{ marginTop: 12 }} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 12,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.88)',
    position: 'relative',
  },
  avatarCircle: { backgroundColor: '#D6E8FF' },
  redDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: colors.redDot,
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  heroCard: {
    borderRadius: radii.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderLight,
    minHeight: 172,
    position: 'relative',
    ...shadows.card,
  },
  heroBgImg: {
    position: 'absolute',
    right: -18,
    top: 0,
    bottom: 0,
    width: '74%',
    height: '100%',
  },
  heroOverlay: {
    flex: 1,
    padding: 16,
    justifyContent: 'center',
    minHeight: 172,
  },
  heroTextCol: { width: '58%' },
  heroTitle: { fontSize: 20.5, fontWeight: '800', color: colors.navy, lineHeight: 24 },
  heroTeal: { color: colors.tealPrimary, fontStyle: 'italic' },
  heroSub: { fontSize: 12.2, fontWeight: '500', color: colors.textSecondary, marginTop: 7, lineHeight: 17 },
  exploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: colors.navy,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radii.pill,
    marginTop: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    ...shadows.soft,
  },
  exploreBtnText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 10 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.navy },
  viewAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  viewAllText: { fontSize: 13, fontWeight: '700', color: colors.bluePrimary },
  grid4: { flexDirection: 'row', gap: 8 },
  actionTile: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    ...shadows.soft,
  },
  actionIconWrap: { height: 38, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  actionLabel: { fontSize: 11, fontWeight: '700', color: colors.navy, textAlign: 'center', lineHeight: 14 },
  calcBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.xl,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#C5E9EE',
    ...shadows.soft,
  },
  calcTitle: { fontSize: 19, fontWeight: '800', color: colors.navy },
  calcSub: { fontSize: 13, color: colors.textSecondary, marginTop: 3, lineHeight: 18 },
  calcBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderWidth: 1.5,
    borderColor: colors.bluePrimary,
    backgroundColor: 'rgba(255,255,255,0.78)',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: radii.pill,
    marginTop: 12,
  },
  calcBtnText: { color: colors.bluePrimary, fontSize: 13, fontWeight: '700' },
  calcImg: { width: 118, height: 102 },
  catTile: {
    flex: 1,
    borderRadius: radii.lg,
    paddingVertical: 14,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(11,34,83,0.05)',
  },
  catLabel: { fontSize: 11.2, fontWeight: '700', color: colors.navy, textAlign: 'center', lineHeight: 14 },
  appsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 12,
    marginTop: 16,
    gap: 10,
    ...shadows.soft,
  },
  appsTitle: { fontSize: 14.5, fontWeight: '800', color: colors.navy },
  appsSub: { fontSize: 11.5, color: colors.textSecondary, marginTop: 1 },
  viewStatusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1.3,
    borderColor: colors.bluePrimary,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.white,
  },
  viewStatusText: { fontSize: 12, fontWeight: '700', color: colors.bluePrimary },
});
