import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
  Modal,
  FlatList,
  Alert,
  Share,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import { SharePhoneGraphic } from '../../components/BrandMarks';
import GradientButton from '../../components/GradientButton';
import InfoBanner from '../../components/InfoBanner';
import { LOAN_AMOUNT_OPTIONS } from '../../data/staticData';
import { api } from '../../services/api';
import { useAuth } from '../../services/authContext';
import { useApplications } from '../../services/applicationsContext';
import { colors } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

const REF_LOAN_TYPES = ['Home Loan', 'Loan Against Property', 'Auto Loan', 'Personal Loan', 'Education Loan', 'Business Loan'];

export default function ReferEarnScreen({ navigation, route }) {
  const { token, user } = useAuth();
  const { referrals, refresh } = useApplications();
  const [mode, setMode] = useState(route.params?.initialTab === 'app' ? 'app' : 'loan');

  const shareInvite = async () => {
    try {
      await Share.share({
        message: `Hi! I'm using Loan Solutions for easy Home, Personal & Business Loans. Check your eligibility & EMI here — referred by ${user?.fullName || 'a friend'}.`,
      });
    } catch {
      // ignore
    }
  };

  // Loan Refer form
  const [friendName, setFriendName] = useState('');
  const [friendPhone, setFriendPhone] = useState('');
  const [loanType, setLoanType] = useState('');
  const [loanAmount, setLoanAmount] = useState('');
  const [picker, setPicker] = useState(null);

  // App Refer form
  const [friendEmail, setFriendEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLoanRefer = async () => {
    if (!friendName.trim() || friendPhone.replace(/\D/g, '').length !== 10 || !loanType || !loanAmount) {
      Alert.alert('Missing Details', 'Please fill in all required referral fields.');
      return;
    }
    setLoading(true);
    try {
      await api.submitReferral(token, {
        friendName: friendName.trim(),
        friendPhone: friendPhone.trim(),
        loanType,
        loanAmount,
      });
      await refresh();
      Alert.alert('Referral Submitted!', 'Thank you! Your referral is now tracked under Referral Leads.');
      setFriendName('');
      setFriendPhone('');
      setLoanType('');
      setLoanAmount('');
    } catch (err) {
      Alert.alert('Submission Failed', err.message || 'Unable to submit referral right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleAppInvite = async () => {
    if (!friendEmail.includes('@')) {
      Alert.alert('Valid Email Required', 'Please enter your friend’s email address.');
      return;
    }
    setLoading(true);
    try {
      await api.sendAppInvite(token, { friendEmail: friendEmail.trim() });
      Alert.alert('Invitation Sent!', `Your app invitation for ${friendEmail.trim()} has been recorded.`);
      setFriendEmail('');
    } catch (err) {
      Alert.alert('Invite Failed', err.message || 'Unable to send invitation right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenShell hasTabBar>
      <BrandHeader
        showBack
        onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('HomeTab'))}
        showHome
        onHome={() => navigation.navigate('HomeTab')}
      />

      {/* Dynamic Hero Matching Both Mockups */}
      <View style={styles.heroRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.titleRow}>
            <Text style={styles.titleNavy}>Refer &amp; </Text>
            <Text style={styles.titleTeal}>Earn</Text>
          </Text>
          <Text style={styles.subtitle}>
            {mode === 'loan'
              ? 'Share Loan Solutions with your friends & family and get rewarded!'
              : 'Share our Mobile App with your friends & family!'}
          </Text>
          {mode === 'loan' && (
            <View style={styles.payoutRibbon}>
              <Text style={styles.payoutRibbonSmall}>When you refer a Loan, you earn upto</Text>
              <Text style={styles.payoutRibbonBig}>
                <Text style={{ color: colors.gold }}>1%</Text> Payout*
              </Text>
            </View>
          )}
        </View>
        <Image
          source={
            mode === 'loan'
              ? require('../../../assets/illustrations/refer-loan-art.png')
              : require('../../../assets/illustrations/refer-app-art.png')
          }
          style={styles.heroImg}
          resizeMode="contain"
        />
      </View>

      {/* Segmented Toggle: Loan Refer | App Refer (No Payout) */}
      <View style={styles.segmentWrap}>
        <TouchableOpacity
          style={[styles.segBtn, mode === 'loan' && styles.segBtnActive]}
          onPress={() => setMode('loan')}
          activeOpacity={0.85}
        >
          <Ionicons name="people" size={18} color={mode === 'loan' ? colors.white : colors.navy} />
          <Text style={[styles.segText, mode === 'loan' && styles.segTextActive]}>Loan Refer</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segBtn, mode === 'app' && styles.segBtnActive]}
          onPress={() => setMode('app')}
          activeOpacity={0.85}
        >
          <Ionicons name="phone-portrait-outline" size={18} color={mode === 'app' ? colors.white : colors.navy} />
          <View>
            <Text style={[styles.segText, mode === 'app' && styles.segTextActive]}>App Refer</Text>
            <Text style={[styles.segSub, mode === 'app' && { color: '#DBEAFE' }]}>(No Payout)</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Form Card */}
      {mode === 'loan' ? (
        <View style={styles.card}>
          <View style={styles.formHead}>
            <MaterialCommunityIcons name="bullhorn" size={20} color={colors.bluePrimary} />
            <Text style={styles.formTitle}>Refer a Loan</Text>
          </View>
          <Text style={styles.formSub}>Fill in the details below to refer someone for a loan.</Text>

          <View style={styles.inputBox}>
            <Ionicons name="person" size={17} color={colors.bluePrimary} style={{ marginRight: 8 }} />
            <TextInput
              style={styles.input}
              value={friendName}
              onChangeText={setFriendName}
              placeholder="Your Friend's Name *"
              placeholderTextColor={colors.textPlaceholder}
            />
          </View>

          <View style={styles.inputBox}>
            <Ionicons name="call" size={17} color={colors.bluePrimary} style={{ marginRight: 8 }} />
            <TextInput
              style={styles.input}
              value={friendPhone}
              onChangeText={(t) => setFriendPhone(t.replace(/[^\d]/g, '').slice(0, 10))}
              placeholder="Mobile Number *"
              placeholderTextColor={colors.textPlaceholder}
              keyboardType="phone-pad"
            />
          </View>

          <TouchableOpacity style={styles.inputBox} onPress={() => setPicker('type')}>
            <Ionicons name="briefcase" size={17} color={colors.bluePrimary} style={{ marginRight: 8 }} />
            <Text style={styles.dropLabel}>Loan Type <Text style={{ color: colors.danger }}>*</Text></Text>
            <Text style={[styles.dropVal, !loanType && { color: colors.textPlaceholder }]}>
              {loanType || 'Select Loan Type'}
            </Text>
            <Ionicons name="chevron-down" size={16} color={colors.navy} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.inputBox} onPress={() => setPicker('amount')}>
            <Text style={styles.rupee}>₹</Text>
            <Text style={styles.dropLabel}>Loan Amount <Text style={{ color: colors.danger }}>*</Text></Text>
            <Text style={[styles.dropVal, !loanAmount && { color: colors.textPlaceholder }]}>
              {loanAmount || 'Select Amount'}
            </Text>
            <Ionicons name="chevron-down" size={16} color={colors.navy} />
          </TouchableOpacity>

          <GradientButton
            title="Submit Referral"
            onPress={handleLoanRefer}
            loading={loading}
            leftIcon={<Ionicons name="paper-plane" size={18} color={colors.white} />}
            style={{ marginTop: 6 }}
          />
        </View>
      ) : (
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14, gap: 12 }}>
            <SharePhoneGraphic size={48} />
            <View style={{ flex: 1 }}>
              <Text style={styles.formTitle}>Refer Our App</Text>
              <Text style={styles.formSub}>
                Invite your friends to download and use the Loan Solutions app.
              </Text>
            </View>
          </View>

          <Text style={styles.fieldLabel}>
            Enter Friend’s Email Address <Text style={{ color: colors.danger }}>*</Text>
          </Text>
          <View style={styles.inputBox}>
            <Ionicons name="mail-outline" size={18} color={colors.navy} style={{ marginRight: 8 }} />
            <TextInput
              style={styles.input}
              value={friendEmail}
              onChangeText={setFriendEmail}
              placeholder="example@mail.com"
              placeholderTextColor={colors.textPlaceholder}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <GradientButton
            title="Send Invitation"
            onPress={handleAppInvite}
            loading={loading}
            leftIcon={<Ionicons name="paper-plane" size={18} color={colors.white} />}
            style={{ marginTop: 8 }}
          />
        </View>
      )}

      {/* How It Works */}
      <View style={styles.howWrap}>
        <View style={styles.howPill}>
          <Text style={styles.howPillText}>How It Works?</Text>
        </View>
        <View style={styles.howCard}>
          {(mode === 'loan'
            ? [
                { n: '1', icon: 'share-social', text: 'Share\nyour referral', color: colors.bluePrimary },
                { n: '2', icon: 'people', text: 'Your friend\napplies for a loan', color: colors.bluePrimary },
                { n: '3', icon: 'trophy', text: 'You earn up to\n1% payout*', color: '#F59E0B' },
              ]
            : [
                { n: '1', icon: 'share-social', text: 'Share\nthe app link', color: colors.bluePrimary },
                { n: '2', icon: 'download', text: 'Your friend\ndownloads & registers', color: colors.bluePrimary },
                { n: '3', icon: 'checkbox', text: 'They enjoy\nour app', color: colors.tealPrimary },
              ]
          ).map((step, idx) => (
            <React.Fragment key={step.n}>
              <View style={styles.howStep}>
                <View style={styles.howCircle}>
                  <View style={styles.howNumBadge}>
                    <Text style={styles.howNumText}>{step.n}</Text>
                  </View>
                  <Ionicons name={step.icon} size={22} color={step.color} />
                </View>
                <Text style={styles.howLabel}>{step.text}</Text>
              </View>
              {idx < 2 && <Ionicons name="arrow-forward" size={16} color={colors.bluePrimary} style={{ marginTop: -18 }} />}
            </React.Fragment>
          ))}
        </View>
      </View>

      <InfoBanner
        text={
          mode === 'loan'
            ? 'Payout is subject to successful loan conversion and applicable terms & conditions.'
            : 'No payout is applicable for App Referrals.'
        }
        tone="blue"
        style={{ marginTop: 12 }}
      />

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
          paddingVertical: 11,
          marginTop: 10,
        }}
        onPress={shareInvite}
      >
        <Ionicons name="share-social" size={18} color={colors.bluePrimary} />
        <Text style={{ fontSize: 13, fontWeight: '800', color: colors.bluePrimary }}>Share Invite via WhatsApp / Apps</Text>
      </TouchableOpacity>

      <View style={[styles.card, { marginTop: 12 }]}>
        <Text style={[styles.formTitle, { marginBottom: 8 }]}>My Referral Milestones ({(referrals || []).length})</Text>
        {(referrals || []).length === 0 ? (
          <Text style={styles.formSub}>No referrals tracked yet. Submit a friend’s loan lead above to track milestones here.</Text>
        ) : (
          (referrals || []).map((r, idx) => {
            const st = String(r.status || 'Referred');
            const isPaid = /disbursed|converted|approved/i.test(st);
            return (
              <View
                key={r.id || idx}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 9,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.divider,
                }}
              >
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.navy }}>{r.friendName || r.full_name}</Text>
                  <Text style={{ fontSize: 11.5, color: colors.textSecondary }}>{r.loanType || r.loan_type || 'Loan'} · {r.dateLabel || ''}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <View style={{ backgroundColor: isPaid ? '#E3F8EE' : '#E5F2FF', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
                    <Text style={{ fontSize: 10.5, fontWeight: '800', color: isPaid ? '#0A7A49' : '#0052CC' }}>{st.toUpperCase()}</Text>
                  </View>
                  <Text style={{ fontSize: 10, fontWeight: '700', color: isPaid ? '#0A7A49' : colors.textMuted, marginTop: 2 }}>
                    Reward: {isPaid ? 'Eligible' : 'Pending'}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Pickers */}
      <Modal visible={Boolean(picker)} transparent animationType="fade" onRequestClose={() => setPicker(null)}>
        <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setPicker(null)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {picker === 'type' ? 'Select Loan Type' : 'Select Loan Amount'}
            </Text>
            <FlatList
              data={picker === 'type' ? REF_LOAN_TYPES : LOAN_AMOUNT_OPTIONS}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.modalItem}
                  onPress={() => {
                    if (picker === 'type') setLoanType(item);
                    else setLoanAmount(item);
                    setPicker(null);
                  }}
                >
                  <Text style={styles.modalItemText}>{item}</Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 12 },
  titleRow: { lineHeight: 34 },
  titleNavy: { fontSize: 28, fontWeight: '800', color: colors.navy },
  titleTeal: { fontSize: 28, fontWeight: '800', color: colors.tealPrimary },
  subtitle: { fontSize: 12.5, fontWeight: '500', color: colors.textSecondary, marginTop: 4, lineHeight: 17 },
  heroImg: { width: 132, height: 118, marginLeft: 4 },
  payoutRibbon: {
    backgroundColor: colors.navy,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  payoutRibbonSmall: { color: '#E2E8F0', fontSize: 10.5, fontWeight: '600' },
  payoutRibbonBig: { color: colors.white, fontSize: 19, fontWeight: '800', marginTop: 1 },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: colors.blueTint,
    borderRadius: radii.pill,
    padding: 4,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  segBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  segBtnActive: { backgroundColor: colors.bluePrimary },
  segText: { fontSize: 13.5, fontWeight: '800', color: colors.navy },
  segTextActive: { color: colors.white },
  segSub: { fontSize: 9.5, fontWeight: '600', color: colors.textSecondary, textAlign: 'center' },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 16,
    ...shadows.card,
  },
  formHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  formTitle: { fontSize: 18, fontWeight: '800', color: colors.navy },
  formSub: { fontSize: 12.2, color: colors.textSecondary, marginTop: 3, marginBottom: 12 },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: colors.navy, marginBottom: 6 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radii.md,
    height: 46,
    paddingHorizontal: 12,
    marginBottom: 10,
    backgroundColor: colors.white,
  },
  input: { flex: 1, fontSize: 13.5, color: colors.navy },
  rupee: { fontSize: 16, fontWeight: '800', color: colors.bluePrimary, marginRight: 8 },
  dropLabel: { fontSize: 12.5, fontWeight: '700', color: colors.navy, marginRight: 6 },
  dropVal: { flex: 1, fontSize: 12.5, fontWeight: '600', color: colors.navy, textAlign: 'right', marginRight: 6 },
  howWrap: { marginTop: 22, position: 'relative' },
  howPill: {
    position: 'absolute',
    top: -12,
    alignSelf: 'center',
    backgroundColor: colors.blueDeep,
    paddingHorizontal: 18,
    paddingVertical: 5,
    borderRadius: radii.pill,
    zIndex: 10,
    elevation: 6,
  },
  howPillText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  howCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingTop: 24,
    paddingBottom: 14,
    paddingHorizontal: 8,
    ...shadows.soft,
  },
  howStep: { flex: 1, alignItems: 'center', gap: 6 },
  howCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  howNumBadge: {
    position: 'absolute',
    top: -4,
    left: 14,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.bluePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  howNumText: { color: colors.white, fontSize: 10, fontWeight: '800' },
  howLabel: { fontSize: 10.5, fontWeight: '700', color: colors.navy, textAlign: 'center', lineHeight: 13.5 },
  modalBg: { flex: 1, backgroundColor: 'rgba(11,34,83,0.45)', justifyContent: 'center', padding: 28 },
  modalCard: { backgroundColor: colors.white, borderRadius: radii.lg, padding: 16, maxHeight: 360 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: colors.navy, marginBottom: 10 },
  modalItem: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.borderLight },
  modalItemText: { fontSize: 15, fontWeight: '600', color: colors.navy },
});

