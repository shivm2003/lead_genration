import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import { BrandLogoRow } from '../../components/BrandHeader';
import TrustStrip from '../../components/TrustStrip';
import { HOME_CATEGORIES } from '../../data/staticData';
import { colors, gradients } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

export default function HomeScreen({ navigation }) {
  const quickActions = [
    {
      key: 'emi',
      label: 'EMI\nCalculator',
      icon: 'calculator',
      color: '#0057D9',
      accent: '#F59E0B',
      onPress: () => navigation.navigate('CalculatorTab'),
    },
    {
      key: 'elig',
      label: 'Eligibility\nCalculator',
      icon: 'speedometer',
      color: '#00A896',
      onPress: () => navigation.navigate('EligibilityCalculator'),
    },
    {
      key: 'apply',
      label: 'Apply\nfor Loan',
      icon: 'file-document-plus',
      lib: 'MCI',
      color: '#0057D9',
      onPress: () => navigation.navigate('ApplyLoan'),
    },
    {
      key: 'support',
      label: 'Get Help &\nSupport',
      icon: 'headset',
      color: '#0057D9',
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
            onPress={() => navigation.navigate('ApplicationsTab')}
            activeOpacity={0.75}
          >
            <Ionicons name="notifications-outline" size={22} color={colors.navy} />
            <View style={styles.redDot} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.iconCircle, styles.avatarCircle]}
            onPress={() => navigation.navigate('ProfileTab')}
            activeOpacity={0.75}
          >
            <Ionicons name="person" size={20} color={colors.navy} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Hero Banner */}
      <LinearGradient
        colors={gradients.bannerHero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCard}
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
        <Image
          source={require('../../../assets/illustrations/home-hero-couple.png')}
          style={styles.heroImg}
          resizeMode="cover"
        />
      </LinearGradient>

      {/* Quick Actions */}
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
            <View style={styles.actionIconWrap}>
              {act.lib === 'MCI' ? (
                <MaterialCommunityIcons name={act.icon} size={30} color={act.color} />
              ) : (
                <Ionicons name={act.icon} size={30} color={act.color} />
              )}
            </View>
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
      <View style={styles.appsCard}>
        <View style={styles.appsIconBox}>
          <MaterialCommunityIcons name="clipboard-check" size={28} color={colors.bluePrimary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.appsTitle}>Your Applications</Text>
          <Text style={styles.appsSub}>Track your loan application status</Text>
        </View>
        <TouchableOpacity
          style={styles.viewStatusBtn}
          activeOpacity={0.82}
          onPress={() => navigation.navigate('ApplicationsTab')}
        >
          <Text style={styles.viewStatusText}>View Status</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.bluePrimary} />
        </TouchableOpacity>
      </View>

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
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.85)',
    position: 'relative',
  },
  avatarCircle: {
    backgroundColor: '#D6E8FF',
  },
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
    flexDirection: 'row',
    borderRadius: radii.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderLight,
    minHeight: 168,
    ...shadows.card,
  },
  heroTextCol: {
    flex: 1.15,
    padding: 16,
    justifyContent: 'center',
    zIndex: 2,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.navy,
    lineHeight: 24,
  },
  heroTeal: {
    color: colors.tealPrimary,
    fontStyle: 'italic',
  },
  heroSub: {
    fontSize: 12.2,
    fontWeight: '500',
    color: colors.textSecondary,
    marginTop: 7,
    lineHeight: 17,
  },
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
  },
  exploreBtnText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
  heroImg: {
    flex: 0.95,
    height: '100%',
    minHeight: 168,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.navy,
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.bluePrimary,
  },
  grid4: {
    flexDirection: 'row',
    gap: 8,
  },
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
  actionIconWrap: {
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  actionLabel: {
    fontSize: 11.2,
    fontWeight: '700',
    color: colors.navy,
    textAlign: 'center',
    lineHeight: 14,
  },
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
  calcTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: colors.navy,
  },
  calcSub: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 3,
    lineHeight: 18,
  },
  calcBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderWidth: 1.5,
    borderColor: colors.bluePrimary,
    backgroundColor: 'rgba(255,255,255,0.72)',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: radii.pill,
    marginTop: 12,
  },
  calcBtnText: {
    color: colors.bluePrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  calcImg: {
    width: 112,
    height: 98,
  },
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
  catLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.navy,
    textAlign: 'center',
    lineHeight: 14.5,
  },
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
  appsIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appsTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: colors.navy,
  },
  appsSub: {
    fontSize: 11.5,
    color: colors.textSecondary,
    marginTop: 1,
  },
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
  viewStatusText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.bluePrimary,
  },
});
