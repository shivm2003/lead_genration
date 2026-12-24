import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
  Modal,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, FontAwesome5, MaterialCommunityIcons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import { BankLogoMark } from '../../components/BrandMarks';
import GradientButton from '../../components/GradientButton';
import InfoBanner from '../../components/InfoBanner';
import { OFFER_CATEGORIES, PARTNER_OFFERS } from '../../data/staticData';
import { colors, gradients } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

export default function OffersScreen({ navigation }) {
  const [activeCategory, setActiveCategory] = useState('Home Loan');
  const [selectedOffer, setSelectedOffer] = useState(null);

  const filteredOffers = PARTNER_OFFERS.filter((o) => o.category === activeCategory);

  const mapToApplyLoanType = (category) =>
    category === 'LAP' ? 'Loan Against Property' : category;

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

      {/* Fixed-height Horizontal Category Filter Pills (prevents vertical stretch!) */}
      <View style={styles.pillBarWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pillRow}
          style={styles.pillScroll}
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
      </View>

      {/* Partner Offer Cards (3 balanced cards per loan type!) */}
      <View style={styles.listWrap}>
        {filteredOffers.map((offer) => (
          <View key={offer.id} style={styles.offerCard}>
            {/* Left Authentic Bank SVG Logo */}
            <View style={styles.bankBox}>
              <BankLogoMark id={offer.id} />
            </View>

            <View style={styles.cardDiv} />

            {/* Right Content */}
            <View style={styles.cardContent}>
              <View style={styles.cardTopRow}>
                <View style={styles.titleCol}>
                  <Text style={styles.offerTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {offer.title}
                  </Text>
                  <Text style={styles.offerTagline} numberOfLines={1}>
                    {offer.tagline}
                  </Text>
                </View>
                <View style={[styles.offerBadge, { backgroundColor: offer.badgeBg }]}>
                  <Text style={[styles.offerBadgeText, { color: offer.badgeText }]} numberOfLines={1}>
                    {offer.badge}
                  </Text>
                </View>
              </View>

              <View style={styles.cardBottomRow}>
                <View style={styles.metricsRow}>
                  <View style={styles.metric}>
                    <View style={styles.metricIconCircle}>
                      <Text style={styles.metricIconPct}>%</Text>
                    </View>
                    <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
                      {offer.rate}
                    </Text>
                    <Text style={styles.metricLabel}>(Indicative)</Text>
                  </View>
                  <View style={styles.metricDiv} />
                  <View style={styles.metric}>
                    <MaterialCommunityIcons name="sack" size={15} color={colors.blueDeep} style={{ marginBottom: 2 }} />
                    <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}>
                      {offer.amount}
                    </Text>
                    <Text style={styles.metricLabel}>(Loan Amt)</Text>
                  </View>
                  <View style={styles.metricDiv} />
                  <View style={styles.metric}>
                    <Ionicons name="calendar" size={14} color={colors.blueDeep} style={{ marginBottom: 2 }} />
                    <Text style={styles.metricTenure}>{offer.tenure}</Text>
                  </View>
                </View>

                <View style={styles.btnCol}>
                  <TouchableOpacity
                    style={styles.viewOfferBtn}
                    activeOpacity={0.82}
                    onPress={() => setSelectedOffer(offer)}
                  >
                    <Text style={styles.viewOfferText}>View Offer</Text>
                    <Ionicons name="arrow-forward" size={11} color={colors.white} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.enquireBtn}
                    activeOpacity={0.82}
                    onPress={() =>
                      navigation.navigate('ApplyLoan', {
                        preselectedLoan: mapToApplyLoanType(offer.category),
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

      {/* Offer Details Modal (opens on "View Offer") */}
      <Modal
        visible={Boolean(selectedOffer)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedOffer(null)}
      >
        <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setSelectedOffer(null)}>
          {selectedOffer && (
            <TouchableOpacity style={styles.modalCard} activeOpacity={1} onPress={() => {}}>
              <View style={styles.modalTop}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <View style={[styles.offerBadge, { backgroundColor: selectedOffer.badgeBg, alignSelf: 'flex-start', marginBottom: 6 }]}>
                    <Text style={[styles.offerBadgeText, { color: selectedOffer.badgeText }]}>
                      {selectedOffer.badge}
                    </Text>
                  </View>
                  <Text style={styles.modalTitle}>{selectedOffer.title}</Text>
                  <Text style={styles.offerTagline}>{selectedOffer.tagline}</Text>
                </View>
                <TouchableOpacity style={styles.modalClose} onPress={() => setSelectedOffer(null)}>
                  <Ionicons name="close" size={20} color={colors.navy} />
                </TouchableOpacity>
              </View>

              <View style={styles.modalStats}>
                <View style={styles.modalStatItem}>
                  <Text style={styles.modalStatLabel}>Interest Rate</Text>
                  <Text style={styles.modalStatVal}>{selectedOffer.rate}</Text>
                </View>
                <View style={styles.modalStatItem}>
                  <Text style={styles.modalStatLabel}>Loan Amount</Text>
                  <Text style={styles.modalStatVal}>{selectedOffer.amount}</Text>
                </View>
                <View style={styles.modalStatItem}>
                  <Text style={styles.modalStatLabel}>Processing Fee</Text>
                  <Text style={styles.modalStatVal}>{selectedOffer.fee || 'As per lender'}</Text>
                </View>
              </View>

              <Text style={styles.modalSubHead}>Key Highlights</Text>
              {(selectedOffer.highlights || []).map((h) => (
                <View key={h} style={styles.modalBullet}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.greenWhatsApp} />
                  <Text style={styles.modalBulletText}>{h}</Text>
                </View>
              ))}

              <GradientButton
                title="Apply for this Offer"
                rightIcon={<Ionicons name="arrow-forward" size={18} color={colors.white} />}
                style={{ marginTop: 14 }}
                height={48}
                onPress={() => {
                  const category = selectedOffer.category;
                  setSelectedOffer(null);
                  navigation.navigate('ApplyLoan', {
                    preselectedLoan: mapToApplyLoanType(category),
                  });
                }}
              />
            </TouchableOpacity>
          )}
        </TouchableOpacity>
      </Modal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 8 },
  titleNavy: { fontSize: 25, fontWeight: '800', color: colors.navy, lineHeight: 28 },
  titleTeal: { fontSize: 26, fontWeight: '800', color: colors.tealPrimary, lineHeight: 30 },
  subtitle: { fontSize: 12.2, color: colors.textSecondary, marginTop: 4, lineHeight: 17 },
  heroImg: { width: 132, height: 102 },
  pillBarWrap: { flexGrow: 0, flexShrink: 0, height: 42, marginBottom: 10 },
  pillScroll: { flexGrow: 0 },
  pillRow: { gap: 8, alignItems: 'center', paddingVertical: 2 },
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
    height: 36,
  },
  catPillActive: {
    backgroundColor: colors.bluePrimary,
    borderColor: colors.bluePrimary,
  },
  catPillText: { fontSize: 12.5, fontWeight: '700', color: colors.navy },
  catPillTextActive: { color: colors.white },
  listWrap: { gap: 10 },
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
  bankBox: { width: 68, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, flexShrink: 0 },
  cardDiv: { width: 1, alignSelf: 'stretch', backgroundColor: colors.borderLight, marginHorizontal: 8 },
  cardContent: { flex: 1, minWidth: 0 },
  cardTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6 },
  titleCol: { flex: 1, minWidth: 0 },
  offerTitle: { fontSize: 13, fontWeight: '800', color: colors.navy },
  offerTagline: { fontSize: 10.5, color: colors.textSecondary, marginTop: 1 },
  offerBadge: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: radii.pill, flexShrink: 0 },
  offerBadgeText: { fontSize: 9, fontWeight: '700' },
  cardBottomRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 8, gap: 6 },
  metricsRow: { flexDirection: 'row', alignItems: 'flex-start', flex: 1, minWidth: 0 },
  metric: { flex: 1, alignItems: 'flex-start' },
  metricIconCircle: {
    width: 15,
    height: 15,
    borderRadius: 7.5,
    backgroundColor: colors.blueDeep,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  metricIconPct: { color: colors.white, fontSize: 9, fontWeight: '900' },
  metricDiv: { width: 1, height: 32, backgroundColor: colors.borderLight, marginHorizontal: 4 },
  metricValue: { fontSize: 10, fontWeight: '800', color: colors.navy },
  metricLabel: { fontSize: 8.2, color: colors.textSecondary, marginTop: 1 },
  metricTenure: { fontSize: 8.8, fontWeight: '700', color: colors.navy, lineHeight: 11 },
  btnCol: { gap: 4, width: 84, flexShrink: 0 },
  viewOfferBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    backgroundColor: colors.bluePrimary,
    borderRadius: radii.pill,
    paddingVertical: 5.5,
  },
  viewOfferText: { color: colors.white, fontSize: 9.8, fontWeight: '700' },
  enquireBtn: {
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.bluePrimary,
    borderRadius: radii.pill,
    paddingVertical: 4.5,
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
  modalBg: { flex: 1, backgroundColor: 'rgba(11,34,83,0.48)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: colors.white, borderRadius: radii.xl, padding: 18, ...shadows.card },
  modalTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  modalTitle: { fontSize: 19, fontWeight: '800', color: colors.navy },
  modalClose: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.slateTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalStats: {
    flexDirection: 'row',
    backgroundColor: colors.skySoft,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 12,
    marginTop: 14,
    gap: 8,
  },
  modalStatItem: { flex: 1, alignItems: 'center' },
  modalStatLabel: { fontSize: 10, color: colors.textSecondary, fontWeight: '600' },
  modalStatVal: { fontSize: 12.5, color: colors.navy, fontWeight: '800', marginTop: 2, textAlign: 'center' },
  modalSubHead: { fontSize: 13.5, fontWeight: '800', color: colors.navy, marginTop: 14, marginBottom: 6 },
  modalBullet: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 5 },
  modalBulletText: { fontSize: 13, color: colors.textSecondary, fontWeight: '500' },
});
