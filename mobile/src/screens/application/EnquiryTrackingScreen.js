import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, Image, Modal, Alert, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import InfoBanner from '../../components/InfoBanner';
import OutlineButton from '../../components/OutlineButton';
import GradientButton from '../../components/GradientButton';
import { AnimatedLoader, LoadingOverlay } from '../../components/AnimatedLoader';
import { api } from '../../services/api';
import { useAuth } from '../../services/authContext';
import { colors } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

export default function EnquiryTrackingScreen({ navigation, route }) {
  const { token } = useAuth();
  const lookupId = route.params?.leadId || route.params?.refNo;
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(Boolean(lookupId));
  const [error, setError] = useState('');
  const [cbOpen, setCbOpen] = useState(false);
  const [cbSlot, setCbSlot] = useState('Morning 10–1');
  const [cbNote, setCbNote] = useState('');
  const [cbSaving, setCbSaving] = useState(false);

  const sendCallback = async () => {
    if (!lookupId) return;
    setCbSaving(true);
    try {
      const res = await api.requestCallback(token, lookupId, { preferredSlot: cbSlot, note: cbNote.trim() });
      setCbOpen(false);
      setCbNote('');
      Alert.alert('Callback Requested', res.message || 'Our loan advisor will call you in your preferred slot.');
    } catch (err) {
      Alert.alert('Error', err.message || 'Unable to request callback.');
    } finally {
      setCbSaving(false);
    }
  };

  const loadTracking = useCallback(async () => {
    if (!lookupId || !token) {
      setLoading(false);
      setError('No application reference selected.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await api.getTracking(token, lookupId);
      setTracking(data.tracking || null);
    } catch (err) {
      setError(err.message || 'Unable to load tracking status.');
    } finally {
      setLoading(false);
    }
  }, [lookupId, token]);

  useEffect(() => {
    loadTracking();
  }, [loadTracking]);

  const refNo = tracking?.refNo || route.params?.refNo || '—';
  const loanCategory = tracking?.loanCategory || route.params?.loanCategory || '—';
  const steps = tracking?.steps || [];
  const timeline = tracking?.timeline || [];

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
          <View style={{ flex: 1 }}>
            <Text style={styles.refLabel}>Enquiry Reference No.</Text>
            <Text style={styles.refValue} numberOfLines={1}>{refNo}</Text>
          </View>
        </View>
        <View style={styles.refDiv} />
        <View style={styles.refHalf}>
          <Ionicons name="home" size={26} color={colors.bluePrimary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.refLabel}>Loan Category</Text>
            <Text style={styles.refValue} numberOfLines={1}>{loanCategory}</Text>
          </View>
        </View>
      </View>

      {loading ? (
        <AnimatedLoader text="Loading live status…" />
      ) : error ? (
        <View style={styles.stateBox}>
          <Ionicons name="alert-circle-outline" size={32} color={colors.danger} />
          <Text style={styles.stateText}>{error}</Text>
          <OutlineButton title="Retry" onPress={loadTracking} height={38} style={{ marginTop: 10 }} />
        </View>
      ) : (
        <>
          {/* 4-Step Progress Stepper */}
          <View style={styles.stepperCard}>
            {steps.map((s, idx) => (
              <View key={idx} style={styles.stepItem}>
                {idx < steps.length - 1 && (
                  <View
                    style={[
                      styles.stepLine,
                      s.state === 'done' && { backgroundColor: idx === 0 ? colors.greenWhatsApp : colors.bluePrimary },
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
              <TouchableOpacity style={styles.refreshIcon} onPress={loadTracking}>
                <Ionicons name="refresh" size={18} color={colors.white} />
              </TouchableOpacity>
            </View>

            <View style={{ padding: 12 }}>
              {timeline.map((item, idx) => {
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
                      {idx < timeline.length - 1 && <View style={styles.tlLine} />}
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
        </>
      )}

      {/* Leading Partners + Contact Support */}
      {lookupId ? (
        <TouchableOpacity
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: '#EFF6FF',
            borderColor: '#BFDBFE',
            borderWidth: 1,
            borderRadius: radii.lg,
            paddingVertical: 12,
            marginTop: 12,
          }}
          onPress={() => setCbOpen(true)}
        >
          <Ionicons name="call" size={18} color={colors.bluePrimary} />
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.bluePrimary }}>Request Advisor Callback</Text>
        </TouchableOpacity>
      ) : null}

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

      <Modal visible={cbOpen} transparent animationType="slide" onRequestClose={() => setCbOpen(false)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: 'rgba(11,34,83,0.4)', justifyContent: 'flex-end' }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={{ backgroundColor: colors.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={{ fontSize: 17, fontWeight: '800', color: colors.navy }}>Request Callback</Text>
              <TouchableOpacity onPress={() => setCbOpen(false)}><Ionicons name="close" size={24} color={colors.navy} /></TouchableOpacity>
            </View>
            <Text style={{ fontSize: 12.5, color: colors.textSecondary, marginBottom: 8 }}>Preferred Time Slot</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {['Morning 10–1', 'Afternoon 2–5', 'Evening 5–8'].map((slot) => (
                <TouchableOpacity
                  key={slot}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor: cbSlot === slot ? colors.bluePrimary : '#F1F5F9',
                  }}
                  onPress={() => setCbSlot(slot)}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: cbSlot === slot ? colors.white : colors.navy }}>{slot}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={{ borderWidth: 1, borderColor: colors.borderLight, borderRadius: radii.md, padding: 10, minHeight: 70, textAlignVertical: 'top', color: colors.navy }}
              multiline
              value={cbNote}
              onChangeText={setCbNote}
              placeholder="Optional question for your loan advisor…"
            />
            <GradientButton title="Confirm Callback Request" onPress={sendCallback} style={{ marginTop: 12 }} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <LoadingOverlay visible={cbSaving} text="Sending callback request…" />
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
  refValue: { fontSize: 12.5, fontWeight: '800', color: colors.navy, marginTop: 2 },
  stateBox: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 28,
    alignItems: 'center',
    marginTop: 12,
    gap: 8,
  },
  stateText: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', fontWeight: '600' },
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
  timelineHeaderText: { flex: 1, color: colors.white, fontSize: 15, fontWeight: '800' },
  refreshIcon: { padding: 4 },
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
