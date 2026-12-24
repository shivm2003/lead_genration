import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  Linking,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, FontAwesome } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import InfoBanner from '../../components/InfoBanner';
import OutlineButton from '../../components/OutlineButton';
import { SUPPORT_CONTACT, SUPPORT_FAQS } from '../../data/staticData';
import { colors, gradients } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

export default function HelpSupportScreen({ navigation }) {
  const [openFaq, setOpenFaq] = useState(null);

  const openUrl = async (url, fallbackMsg) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) await Linking.openURL(url);
      else Alert.alert('Contact Us', fallbackMsg);
    } catch {
      Alert.alert('Contact Us', fallbackMsg);
    }
  };

  return (
    <ScreenShell>
      <BrandHeader
        showBack
        onBack={() => navigation.goBack()}
        showHome
        onHome={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })}
      />

      {/* Title + Support Agent Art */}
      <View style={styles.heroRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.titleNavy}>Help &amp;</Text>
          <Text style={styles.titleTeal}>Support</Text>
          <Text style={styles.subtitle}>We are here to assist you with any queries or concerns.</Text>
        </View>
        <Image
          source={require('../../../assets/illustrations/support-agent.png')}
          style={styles.heroImg}
          resizeMode="contain"
        />
      </View>

      {/* Call Us & Chat on WhatsApp 2-Column Cards */}
      <View style={styles.contactGrid}>
        <TouchableOpacity
          style={styles.contactCard}
          activeOpacity={0.82}
          onPress={() => openUrl(`tel:${SUPPORT_CONTACT.phone}`, `Call us at ${SUPPORT_CONTACT.phoneDisplay}`)}
        >
          <View style={[styles.contactIcon, { backgroundColor: colors.bluePrimary }]}>
            <Ionicons name="call" size={24} color={colors.white} />
          </View>
          <Text style={styles.contactLabel}>Call Us</Text>
          <Text style={styles.contactPhone}>{SUPPORT_CONTACT.phoneDisplay}</Text>
          <Text style={styles.contactHours}>{SUPPORT_CONTACT.hours}</Text>
        </TouchableOpacity>

        <View style={styles.contactCard}>
          <View style={[styles.contactIcon, { backgroundColor: colors.greenWhatsApp }]}>
            <FontAwesome name="whatsapp" size={26} color={colors.white} />
          </View>
          <Text style={styles.contactLabel}>Chat on WhatsApp</Text>
          <TouchableOpacity
            style={styles.waBtnWrap}
            activeOpacity={0.85}
            onPress={() => openUrl(SUPPORT_CONTACT.whatsappUrl, `WhatsApp us at ${SUPPORT_CONTACT.phoneDisplay}`)}
          >
            <LinearGradient colors={gradients.whatsapp} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.waBtn}>
              <FontAwesome name="whatsapp" size={16} color={colors.white} />
              <Text style={styles.waBtnText}>Open WhatsApp</Text>
              <Ionicons name="arrow-forward" size={14} color={colors.white} />
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>

      {/* Email Us Full-Width Card */}
      <TouchableOpacity
        style={styles.emailCard}
        activeOpacity={0.82}
        onPress={() => openUrl(`mailto:${SUPPORT_CONTACT.email}`, `Email us at ${SUPPORT_CONTACT.email}`)}
      >
        <View style={[styles.contactIcon, { backgroundColor: colors.bluePrimary, marginBottom: 0, marginRight: 14 }]}>
          <Ionicons name="mail" size={24} color={colors.white} />
        </View>
        <View>
          <Text style={styles.emailLabel}>Email Us</Text>
          <Text style={styles.emailVal}>{SUPPORT_CONTACT.email}</Text>
        </View>
      </TouchableOpacity>

      {/* Frequently Asked Questions */}
      <View style={styles.faqCard}>
        <View style={styles.faqHeader}>
          <Ionicons name="help-circle-outline" size={20} color={colors.white} />
          <Text style={styles.faqHeaderText}>Frequently Asked Questions</Text>
        </View>
        {SUPPORT_FAQS.map((faq, idx) => {
          const isOpen = openFaq === idx;
          return (
            <TouchableOpacity
              key={faq.q}
              style={[styles.faqRow, idx > 0 && styles.faqBorder]}
              activeOpacity={0.78}
              onPress={() => setOpenFaq(isOpen ? null : idx)}
            >
              <View style={styles.faqRowTop}>
                <Text style={styles.faqQ}>{faq.q}</Text>
                <Ionicons name={isOpen ? 'chevron-down' : 'chevron-forward'} size={17} color={colors.navy} />
              </View>
              {isOpen && <Text style={styles.faqA}>{faq.a}</Text>}
            </TouchableOpacity>
          );
        })}
      </View>

      <InfoBanner
        text="Our support team is available to help you with any questions related to Loan Solutions."
        tone="green"
        style={{ marginTop: 14 }}
      />

      <View style={styles.raiseWrap}>
        <OutlineButton
          title="Raise a Query"
          leftIcon={<Ionicons name="headset" size={18} color={colors.bluePrimary} />}
          rightIcon={<Ionicons name="chevron-forward" size={16} color={colors.bluePrimary} />}
          style={{ minWidth: 210 }}
          onPress={() => openUrl(SUPPORT_CONTACT.whatsappUrl, `Contact us at ${SUPPORT_CONTACT.email}`)}
        />
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 12 },
  titleNavy: { fontSize: 30, fontWeight: '800', color: colors.navy, lineHeight: 33 },
  titleTeal: { fontSize: 30, fontWeight: '800', color: colors.tealPrimary, lineHeight: 34 },
  subtitle: { fontSize: 13.5, fontWeight: '500', color: colors.textSecondary, marginTop: 6, lineHeight: 19 },
  heroImg: { width: 142, height: 128 },
  contactGrid: { flexDirection: 'row', gap: 10 },
  contactCard: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 14,
    alignItems: 'center',
    ...shadows.soft,
  },
  contactIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  contactLabel: { fontSize: 14.5, fontWeight: '800', color: colors.navy },
  contactPhone: { fontSize: 19, fontWeight: '900', color: colors.navy, marginTop: 4 },
  contactHours: { fontSize: 11, color: colors.textSecondary, marginTop: 3 },
  waBtnWrap: { width: '100%', marginTop: 10 },
  waBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: radii.pill,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  waBtnText: { color: colors.white, fontSize: 11.5, fontWeight: '800' },
  emailCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EAF3FF',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: 18,
    paddingVertical: 14,
    marginTop: 10,
    ...shadows.soft,
  },
  emailLabel: { fontSize: 15, fontWeight: '800', color: colors.navy },
  emailVal: { fontSize: 16, fontWeight: '800', color: colors.navy, marginTop: 2 },
  faqCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: 'hidden',
    marginTop: 14,
    ...shadows.card,
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0A3E99',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  faqHeaderText: { color: colors.white, fontSize: 15.5, fontWeight: '800' },
  faqRow: { paddingHorizontal: 14, paddingVertical: 13 },
  faqBorder: { borderTopWidth: 1, borderTopColor: colors.borderLight },
  faqRowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  faqQ: { flex: 1, fontSize: 13.5, fontWeight: '700', color: colors.navy },
  faqA: { fontSize: 12.5, color: colors.textSecondary, marginTop: 7, lineHeight: 18 },
  raiseWrap: { alignItems: 'center', marginTop: 14 },
});

