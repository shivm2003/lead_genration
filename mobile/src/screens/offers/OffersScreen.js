import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, FontAwesome5, MaterialCommunityIcons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import { BankLogoMark } from '../../components/BrandMarks';
import InfoBanner from '../../components/InfoBanner';
import { OFFER_CATEGORIES, PARTNER_OFFERS } from '../../data/staticData';
import { colors, gradients } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

export default function OffersScreen({ navigation }) {
  const [activeCategory, setActiveCategory] = useState('Home Loan');
  const filteredOffers = PARTNER_OFFERS.filter((o) => o.category === activeCategory);

  return (
    <ScreenShell hasTabBar>
      <BrandHeader
        showBack
        onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('HomeTab'))}
        showHome
        onHome={() => navigation.navigate('HomeTab')}
      />

      {/* Hero Title + Handshake Illustration */}
      <View style={styles.heroRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.titleNavy}>Loan Offers &amp;</Text>
          <Text style={styles.titleTeal}>Lending Partners</Text>
          <Text style={styles.subtitle}>
            Compare top partner offers and choose the best option for you
          </Text>
        </View>
        <Image
          source={require('../../../assets/illustrations/offers-art.png')}
          style={styles.heroImg}
          resizeMode="contain"
        />
      </View>

      {/* DSA Disclaimer */}
      <InfoBanner
        text="Loan Solutions is a DSA platform. Final approval, interest rates and loan terms are decided by our partner banks/NBFCs."
        tone="blue"
        style={{ marginBottom: 12 }}
      />

      {/* Horizontal Category Filter Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pillRow}
      >
        {OFFER_CATEGORIES.map((cat) => {
          const active = activeCategory === cat.key;
          return (
            <TouchableOpacity
              key={cat.key}
              style={[styles.catPill, active && styles.catPillActive]}
              onPress={() => setActiveCategory(cat.key)}
              activeOpacity={0.8}
            >
              <Ionicons
                name={cat.icon}
                size={15}
                color={active ? colors.white : colors.bluePrimary}
              />
              <Text style={[styles.catPillText, active && styles.catPillTextActive]}>
                {cat.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Partner Offer Cards */}
      <View style={{ gap: 10, marginTop: 10 }}>
        {filteredOffers.map((offer) => (
          <View key={offer.id} style={styles.offerCard}>
            {/* Left Authentic Bank SVG Logo */}
            <View style={styles.bankBox}>
              <BankLogoMark id={offer.id} />
            </View>

            <View style={styles.cardDiv} />

            {/* Middle Details + Right Buttons */}
            <View style={{ flex: 1 }}>
              <View style={styles.cardTopRow}>
                <View style={{ flex: 1, paddingRight: 6 }}>
                  <Text style={styles.offerTitle}>{offer.title}</Text>
                  <Text style={styles.offerTagline}>{offer.tagline}</Text>
                </View>
                <View style={[styles.offerBadge, { backgroundColor: offer.badgeBg }]}>
                  <Text style={[styles.offerBadgeText, { color: offer.badgeText }]}>{offer.badge}</Text>
                </View>
              </View>

              <View style={styles.cardBottomRow}>
                <View style={styles.metricsRow}>
                  <View style={styles.metric}>
                    <View style={styles.metricIconCircle}>
                      <Text style={styles.metricIconPct}>%</Text>
                    </View>
                    <Text style={styles.metricValue}>{offer.rate}</Text>
                    <Text style={styles.metricLabel}>(Indicative)</Text>
                  </View>
                  <View style={styles.metricDiv} />
                  <View style={styles.metric}>
                    <MaterialCommunityIcons name="sack" size={16} color={colors.blueDeep} style={{ marginBottom: 2 }} />
                    <Text style={styles.metricValue}>{offer.amount}</Text>
                    <Text style={styles.metricLabel}>(Loan Amt)</Text>
                  </View>
                  <View style={styles.metricDiv} />
                  <View style={styles.metric}>
                    <Ionicons name="calendar" size={15} color={colors.blueDeep} style={{ marginBottom: 2 }} />
                    <Text style={styles.metricLabel}>{offer.tenure}</Text>
                  </View>
                </View>

                <View style={styles.btnCol}>
                  <TouchableOpacity
                    style={styles.viewOfferBtn}
                    onPress={() =>
                      navigation.navigate('ApplyLoan', {
                        preselectedLoan: offer.category === 'LAP' ? 'Loan Against Property' : offer.category,
                      })
                    }
                  >
                    <Text style={styles.viewOfferText}>View Offer</Text>
                    <Ionicons name="arrow-forward" size={12} color={colors.white} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.enquireBtn}
                    onPress={() =>
                      navigation.navigate('ApplyLoan', {
                        preselectedLoan: offer.category === 'LAP' ? 'Loan Against Property' : offer.category,
                      })
                    }
                  >
                    <Text style={styles.enquireText}>Enquire Now</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        ))}
      </View>

      {/* Why Choose Our Partner Offers? */}
      <View style={styles.whyCard}>
        <View style={styles.whyHead}>
          <Ionicons name="star" size={16} color={colors.bluePrimary} />
          <Text style={styles.whyTitle}>Why Choose Our Partner Offers?</Text>
        </View>
        <View style={styles.whyGrid}>
          <View style={styles.whyItem}>
            <FontAwesome5 name="balance-scale" size={18} color={colors.bluePrimary} />
            <Text style={styles.whyLabel}>{'Compare\nMultiple Options'}</Text>
          </View>
          <View style={[styles.whyItem, styles.whyBorder]}>
            <Ionicons name="flash" size={20} color={colors.bluePrimary} />
            <Text style={styles.whyLabel}>{'Get Faster\nProcessing'}</Text>
          </View>
          <View style={[styles.whyItem, styles.whyBorder]}>
            <Ionicons name="shield-checkmark" size={20} color={colors.bluePrimary} />
            <Text style={styles.whyLabel}>{'Trusted\nBanks & NBFCs'}</Text>
          </View>
          <View style={[styles.whyItem, styles.whyBorder]}>
            <Ionicons name="headset" size={20} color={colors.bluePrimary} />
            <Text style={styles.whyLabel}>{'Expert\nSupport'}</Text>
          </View>
        </View>
      </View>

      {/* Blue Need Help? Banner */}
      <LinearGradient colors={gradients.blueHeader} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.helpBanner}>
        <Ionicons name="headset" size={26} color={colors.white} />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.helpTitle}>Need Help?</Text>
          <Text style={styles.helpSub}>Our support team is here to assist you.</Text>
        </View>
        <TouchableOpacity
          style={styles.helpBtn}
          onPress={() => navigation.navigate('HelpSupport')}
        >
          <Text style={styles.helpBtnText}>Contact Support</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.navy} />
        </TouchableOpacity>
      </LinearGradient>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 8 },
  titleNavy: { fontSize: 25, fontWeight: '800', color: colors.navy, lineHeight: 28 },
  titleTeal: { fontSize: 26, fontWeight: '800', color: colors.tealPrimary, lineHeight: 30 },
  subtitle: { fontSize: 12.2, color: colors.textSecondary, marginTop: 4, lineHeight: 17 },
  heroImg: { width: 132, height: 102 },
  pillRow: { gap: 8, paddingVertical: 2 },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1.2,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  catPillActive: {
    backgroundColor: colors.bluePrimary,
    borderColor: colors.bluePrimary,
  },
  catPillText: { fontSize: 12.5, fontWeight: '700', color: colors.navy },
  catPillTextActive: { color: colors.white },
  offerCard: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 10,
    alignItems: 'center',
    ...shadows.soft,
  },
  bankBox: { width: 70, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  metricIconCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.blueDeep,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  metricIconPct: { color: colors.white, fontSize: 9.5, fontWeight: '900' },
  cardDiv: { width: 1, alignSelf: 'stretch', backgroundColor: colors.borderLight, marginHorizontal: 8 },
  cardTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  offerTitle: { fontSize: 13.5, fontWeight: '800', color: colors.navy },
  offerTagline: { fontSize: 10.5, color: colors.textSecondary, marginTop: 1 },
  offerBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radii.pill },
  offerBadgeText: { fontSize: 9.5, fontWeight: '700' },
  cardBottomRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 8, gap: 6 },
  metricsRow: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  metric: { flex: 1 },
  metricDiv: { width: 1, height: 24, backgroundColor: colors.borderLight, marginHorizontal: 4 },
  metricValue: { fontSize: 10.5, fontWeight: '800', color: colors.navy },
  metricLabel: { fontSize: 9, color: colors.textSecondary, marginTop: 1 },
  btnCol: { gap: 4, width: 88 },
  viewOfferBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: colors.bluePrimary,
    borderRadius: radii.pill,
    paddingVertical: 5,
  },
  viewOfferText: { color: colors.white, fontSize: 10, fontWeight: '700' },
  enquireBtn: {
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.bluePrimary,
    borderRadius: radii.pill,
    paddingVertical: 4,
    backgroundColor: colors.white,
  },
  enquireText: { color: colors.navy, fontSize: 9.5, fontWeight: '700' },
  whyCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 12,
    marginTop: 12,
    ...shadows.soft,
  },
  whyHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  whyTitle: { fontSize: 13.5, fontWeight: '800', color: colors.navy },
  whyGrid: { flexDirection: 'row' },
  whyItem: { flex: 1, alignItems: 'center', gap: 4, paddingHorizontal: 2 },
  whyBorder: { borderLeftWidth: 1, borderLeftColor: colors.borderLight },
  whyLabel: { fontSize: 9.5, fontWeight: '700', color: colors.navy, textAlign: 'center', lineHeight: 12 },
  helpBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 12,
    ...shadows.card,
  },
  helpTitle: { color: colors.white, fontSize: 15, fontWeight: '800' },
  helpSub: { color: 'rgba(255,255,255,0.9)', fontSize: 11, marginTop: 1 },
  helpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.white,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  helpBtnText: { fontSize: 11.5, fontWeight: '700', color: colors.navy },
});

