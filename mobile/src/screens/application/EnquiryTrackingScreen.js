import React from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import InfoBanner from '../../components/InfoBanner';
import { TRACKING_SAMPLE } from '../../data/staticData';
import { colors } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

export default function EnquiryTrackingScreen({ navigation, route }) {
  const refNo = route.params?.refNo || TRACKING_SAMPLE.refNo;
  const loanCategory = route.params?.loanCategory || TRACKING_SAMPLE.loanCategory;

  return (
    <ScreenShell>
      <BrandHeader
        showBack
        onBack={() => navigation.goBack()}
        showHome
        onHome={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })}
      />

      {/* Title + Art */}
      <View style={styles.heroRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.titleNavy}>Loan Enquiry</Text>
          <Text style={styles.titleTeal}>Tracking</Text>
          <Text style={styles.subtitle}>Track the status of your loan enquiry in real-time</Text>
        </View>
        <Image
          source={require('../../../assets/illustrations/tracking-art.png')}
          style={styles.heroImg}
          resizeMode="contain"
        />
      </View>

      {/* Ref No. & Loan Category Strip */}
      <View style={styles.refBanner}>
        <View style={styles.refHalf}>
          <Ionicons name="document-text" size={26} color={colors.bluePrimary} />
          <View>
            <Text style={styles.refLabel}>Enquiry Reference No.</Text>
            <Text style={styles.refValue}>{refNo}</Text>
          </View>
        </View>
        <View style={styles.refDiv} />
        <View style={styles.refHalf}>
          <Ionicons name="home" size={26} color={colors.bluePrimary} />
          <View>
            <Text style={styles.refLabel}>Loan Category</Text>
            <Text style={styles.refValue}>{loanCategory}</Text>
          </View>
        </View>
      </View>

      {/* 4-Step Progress Stepper */}
      <View style={styles.stepperCard}>
        {TRACKING_SAMPLE.steps.map((s, idx) => (
          <View key={idx} style={styles.stepItem}>
            {idx < TRACKING_SAMPLE.steps.length - 1 && (
              <View
                style={[
                  styles.stepLine,
                  idx === 0 && { backgroundColor: colors.greenWhatsApp },
                  idx === 1 && { backgroundColor: colors.bluePrimary },
                ]}
              />
            )}
            <View
              style={[
                styles.stepDot,
                s.state === 'done' && { backgroundColor: idx === 0 ? colors.greenWhatsApp : colors.bluePrimary },
                s.state === 'current' && { backgroundColor: colors.white, borderWidth: 3, borderColor: colors.bluePrimary },
              ]}
            >
              {s.state === 'done' ? (
                <Ionicons name="checkmark" size={16} color={colors.white} />
              ) : (
                <Text style={[styles.stepNum, s.state === 'current' && { color: colors.bluePrimary }]}>{idx + 1}</Text>
              )}
            </View>
            <Text style={styles.stepLabel}>{s.label}</Text>
            {s.date ? <Text style={styles.stepDate}>{s.date}</Text> : null}
          </View>
        ))}
      </View>

      {/* Enquiry Timeline */}
      <View style={styles.timelineCard}>
        <View style={styles.timelineHeader}>
          <Ionicons name="time-outline" size={20} color={colors.white} />
          <Text style={styles.timelineHeaderText}>Enquiry Timeline</Text>
        </View>

        <View style={{ padding: 12 }}>
          {TRACKING_SAMPLE.timeline.map((item, idx) => {
            const isCurrent = item.state === 'current';
            const isDone = item.state === 'done';
            return (
              <View key={idx} style={[styles.tlRow, isCurrent && styles.tlRowActive]}>
                <View style={styles.tlLeft}>
                  <View
                    style={[
                      styles.tlDot,
                      isDone && { backgroundColor: colors.greenWhatsApp },
                      isCurrent && { backgroundColor: colors.white, borderWidth: 3, borderColor: colors.bluePrimary },
                      item.state === 'pending' && { backgroundColor: '#CBD5E1' },
                    ]}
                  >
                    {isDone && <Ionicons name="checkmark" size={12} color={colors.white} />}
                    {isCurrent && <View style={styles.tlInnerDot} />}
                    {item.state === 'pending' && <Ionicons name="time-outline" size={12} color="#64748B" />}
                  </View>
                  {idx < TRACKING_SAMPLE.timeline.length - 1 && <View style={styles.tlLine} />}
                </View>

                <Text style={styles.tlTime}>{item.time}</Text>

                <View style={{ flex: 1 }}>
                  <Text style={styles.tlTitle}>{item.title}</Text>
                  <Text style={styles.tlDesc}>{item.desc}</Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {/* Leading Partners + Contact Support */}
      <View style={styles.partnerStrip}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 10 }}>
          <Ionicons name="people" size={26} color={colors.bluePrimary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.partnerTitle}>Connected with Leading Partners</Text>
            <Text style={styles.partnerSub}>We work with trusted banks and NBFCs to get you the best offers.</Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.supportBtn}
          onPress={() => navigation.navigate('HelpSupport')}
          activeOpacity={0.8}
        >
          <Ionicons name="headset" size={15} color={colors.bluePrimary} />
          <Text style={styles.supportBtnText} numberOfLines={1}>Contact Support</Text>
        </TouchableOpacity>
      </View>

      <InfoBanner
        text="Note: Final loan approval, interest rate and terms are decided by our partner bank / NBFC, as per their policy."
        tone="blue"
        style={{ marginTop: 12 }}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 10 },
  titleNavy: { fontSize: 27, fontWeight: '800', color: colors.navy, lineHeight: 31 },
  titleTeal: { fontSize: 29, fontWeight: '800', color: colors.tealPrimary, lineHeight: 33 },
  subtitle: { fontSize: 13, fontWeight: '500', color: colors.textSecondary, marginTop: 4 },
  heroImg: { width: 138, height: 112 },
  refBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EAF3FF',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingVertical: 12,
    paddingHorizontal: 10,
    ...shadows.soft,
  },
  refHalf: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  refDiv: { width: 1, height: 34, backgroundColor: colors.divider, marginHorizontal: 8 },
  refLabel: { fontSize: 10.5, fontWeight: '600', color: colors.textSecondary },
  refValue: { fontSize: 13, fontWeight: '800', color: colors.navy, marginTop: 2 },
  stepperCard: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingVertical: 14,
    paddingHorizontal: 4,
    marginTop: 12,
    ...shadows.soft,
  },
  stepItem: { flex: 1, alignItems: 'center', position: 'relative' },
  stepLine: {
    position: 'absolute',
    top: 14,
    left: '50%',
    right: '-50%',
    height: 2.5,
    backgroundColor: '#DCE6F5',
  },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  stepNum: { color: colors.white, fontSize: 13, fontWeight: '800' },
  stepLabel: { fontSize: 10, fontWeight: '700', color: colors.navy, textAlign: 'center', marginTop: 6, lineHeight: 13 },
  stepDate: { fontSize: 9, color: colors.textSecondary, textAlign: 'center', marginTop: 3, lineHeight: 12 },
  timelineCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: 'hidden',
    marginTop: 12,
    ...shadows.card,
  },
  timelineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0A3E99',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  timelineHeaderText: { color: colors.white, fontSize: 15, fontWeight: '800' },
  tlRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
    gap: 8,
  },
  tlRowActive: { backgroundColor: '#EAF3FF' },
  tlLeft: { alignItems: 'center', width: 24, alignSelf: 'stretch' },
  tlDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tlInnerDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.bluePrimary },
  tlLine: { width: 2, flex: 1, backgroundColor: '#CBD5E1', marginVertical: 2, minHeight: 20 },
  tlTime: { width: 78, fontSize: 10.5, fontWeight: '600', color: colors.navy, lineHeight: 14 },
  tlTitle: { fontSize: 13.5, fontWeight: '800', color: colors.navy },
  tlDesc: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2, lineHeight: 15 },
  partnerStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.greenTint,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: '#C5E9D8',
    padding: 12,
    marginTop: 12,
    gap: 8,
  },
  partnerTitle: { fontSize: 12.5, fontWeight: '800', color: colors.navy },
  partnerSub: { fontSize: 10.5, color: colors.textSecondary, marginTop: 2, lineHeight: 14 },
  supportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1.2,
    borderColor: colors.bluePrimary,
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radii.pill,
  },
  supportBtnText: { fontSize: 11, fontWeight: '700', color: colors.navy },
});

