import React, { useState, useEffect } from 'react';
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
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import PhoneInput from '../../components/PhoneInput';
import GradientButton from '../../components/GradientButton';
import { APPLY_LOAN_TYPES, LOAN_AMOUNT_OPTIONS, REQUIRED_DOCS } from '../../data/staticData';
import { useAuth } from '../../services/authContext';
import { saveLoanDraft } from '../../services/loanDraftStorage';
import { colors } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

export default function ApplyLoanScreen({ navigation, route }) {
  const { user } = useAuth();
  const passedDraft = route.params?.draft;
  const [loanType, setLoanType] = useState(passedDraft?.loanType || route.params?.preselectedLoan || 'Home Loan');
  const [fullName, setFullName] = useState(passedDraft?.fullName || user?.fullName || '');
  const [phone, setPhone] = useState(passedDraft?.phone || (user?.phone || '').replace(/\D/g, '').slice(-10));
  const [email, setEmail] = useState(passedDraft?.email || user?.email || '');
  const [amount, setAmount] = useState(passedDraft?.amount || '');
  const [showAmountPicker, setShowAmountPicker] = useState(false);

  useEffect(() => {
    saveLoanDraft({ loanType, fullName, phone, email, amount });
  }, [loanType, fullName, phone, email, amount]);

  useEffect(() => {
    if (route.params?.preselectedLoan) {
      setLoanType(route.params.preselectedLoan);
    }
  }, [route.params?.preselectedLoan]);

  const handleContinue = () => {
    if (!fullName.trim()) {
      Alert.alert('Full Name Required', 'Please enter your full name.');
      return;
    }
    if (phone.length !== 10) {
      Alert.alert('Mobile Number Required', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!email.includes('@')) {
      Alert.alert('Email Required', 'Please enter a valid email address.');
      return;
    }
    if (!amount) {
      Alert.alert('Loan Amount Required', 'Please select your desired loan amount.');
      return;
    }

    navigation.navigate('ApplicationDetails', {
      draft: { loanType, fullName: fullName.trim(), phone, email: email.trim(), amount },
    });
  };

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
          <Text style={styles.titleNavy}>Apply for</Text>
          <Text style={styles.titleTeal}>Loan</Text>
          <Text style={styles.subtitle}>Get your loan approved in simple steps</Text>
        </View>
        <Image
          source={require('../../../assets/illustrations/apply-art.png')}
          style={styles.heroImg}
          resizeMode="contain"
        />
      </View>

      {/* Select Loan Type Grid */}
      <View style={styles.card}>
        <View style={styles.sectionHead}>
          <Ionicons name="apps" size={18} color={colors.bluePrimary} />
          <Text style={styles.sectionTitle}>Select Loan Type</Text>
        </View>
        <View style={styles.loanGrid}>
          {APPLY_LOAN_TYPES.map((lt) => {
            const selected = loanType === lt.key;
            return (
              <TouchableOpacity
                key={lt.key}
                style={[styles.loanTile, selected && styles.loanTileActive]}
                onPress={() => setLoanType(lt.key)}
                activeOpacity={0.8}
              >
                {selected && (
                  <View style={styles.checkBadge}>
                    <Ionicons name="checkmark" size={11} color={colors.white} />
                  </View>
                )}
                {lt.lib === 'MCI' ? (
                  <MaterialCommunityIcons name={lt.icon} size={24} color={colors.bluePrimary} />
                ) : (
                  <Ionicons name={lt.icon} size={24} color={colors.bluePrimary} />
                )}
                <Text style={styles.loanLabel}>{lt.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Applicant Details */}
      <View style={styles.card}>
        <View style={styles.sectionHead}>
          <Ionicons name="person" size={18} color={colors.bluePrimary} />
          <Text style={styles.sectionTitle}>Applicant Details</Text>
        </View>

        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>
              Full Name <Text style={styles.req}>*</Text>
            </Text>
            <View style={styles.inputBox}>
              <Ionicons name="person-outline" size={15} color={colors.navy} style={{ marginRight: 6 }} />
              <TextInput
                style={styles.input}
                value={fullName}
                onChangeText={setFullName}
                placeholder="Enter your full name"
                placeholderTextColor={colors.textPlaceholder}
              />
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>
              Mobile Number <Text style={styles.req}>*</Text>
            </Text>
            <PhoneInput value={phone} onChangeText={setPhone} placeholder="Enter mobile" compact />
          </View>
        </View>

        <View style={[styles.row2, { marginTop: 10 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>
              Email Address <Text style={styles.req}>*</Text>
            </Text>
            <View style={styles.inputBox}>
              <Ionicons name="mail-outline" size={15} color={colors.navy} style={{ marginRight: 6 }} />
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="Enter your email"
                placeholderTextColor={colors.textPlaceholder}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>
              Loan Amount <Text style={styles.req}>*</Text>
            </Text>
            <TouchableOpacity style={styles.inputBox} onPress={() => setShowAmountPicker(true)}>
              <Text style={styles.rupee}>₹</Text>
              <Text style={[styles.inputText, !amount && { color: colors.textPlaceholder }]} numberOfLines={1}>
                {amount || 'Select Amount'}
              </Text>
              <Ionicons name="chevron-down" size={15} color={colors.navy} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Required Documents Blue Header Card */}
      <View style={styles.docCard}>
        <View style={styles.docHeader}>
          <Ionicons name="document-text" size={18} color={colors.white} />
          <Text style={styles.docHeaderText}>Required Documents</Text>
        </View>
        <View style={styles.docRow}>
          {REQUIRED_DOCS.map((doc, idx) => (
            <View
              key={doc.key}
              style={[styles.docItem, idx < REQUIRED_DOCS.length - 1 && styles.docItemBorder]}
            >
              {doc.lib === 'MCI' ? (
                <MaterialCommunityIcons name={doc.icon} size={24} color={doc.color} />
              ) : (
                <Ionicons name={doc.icon} size={24} color={doc.color} />
              )}
              <Text style={styles.docLabel}>{doc.label}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Compact Trust Bar */}
      <View style={styles.trustBar}>
        <View style={styles.trustItem}>
          <Ionicons name="shield-checkmark" size={18} color={colors.tealPrimary} />
          <Text style={styles.trustLabel}>{'100% Secure\n& Trusted'}</Text>
        </View>
        <View style={styles.trustDiv} />
        <View style={styles.trustItem}>
          <Ionicons name="checkmark-circle" size={16} color={colors.tealPrimary} />
          <Text style={styles.trustLabel}>{'Fast Approval\nProcess'}</Text>
        </View>
        <View style={styles.trustDiv} />
        <View style={styles.trustItem}>
          <Ionicons name="checkmark-circle" size={16} color={colors.tealPrimary} />
          <Text style={styles.trustLabel}>{'Dedicated\nSupport'}</Text>
        </View>
      </View>

      <GradientButton
        title="Submit Application"
        onPress={handleContinue}
        leftIcon={<Ionicons name="paper-plane" size={18} color={colors.white} />}
        style={{ marginTop: 12 }}
      />

      <Text style={styles.tcText}>
        By submitting this form, you agree to our{' '}
        <Text style={styles.tcLink}>Terms &amp; Conditions</Text> and{' '}
        <Text style={styles.tcLink}>Privacy Policy</Text>
      </Text>

      {/* Amount Picker */}
      <Modal visible={showAmountPicker} transparent animationType="fade" onRequestClose={() => setShowAmountPicker(false)}>
        <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setShowAmountPicker(false)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Select Loan Amount</Text>
            <FlatList
              data={LOAN_AMOUNT_OPTIONS}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.modalItem}
                  onPress={() => {
                    setAmount(item);
                    setShowAmountPicker(false);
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
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 8 },
  titleNavy: { fontSize: 28, fontWeight: '800', color: colors.navy, lineHeight: 32 },
  titleTeal: { fontSize: 30, fontWeight: '800', color: colors.tealPrimary, lineHeight: 34 },
  subtitle: { fontSize: 13, fontWeight: '500', color: colors.textSecondary, marginTop: 4 },
  heroImg: { width: 138, height: 108 },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 13,
    marginTop: 10,
    ...shadows.card,
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 10 },
  sectionTitle: { fontSize: 15.5, fontWeight: '800', color: colors.navy },
  loanGrid: { flexDirection: 'row', gap: 6 },
  loanTile: {
    flex: 1,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: '#F6FAFF',
    paddingVertical: 9,
    paddingHorizontal: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    position: 'relative',
  },
  loanTileActive: {
    borderWidth: 2,
    borderColor: colors.bluePrimary,
    backgroundColor: colors.white,
  },
  checkBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.bluePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loanLabel: {
    fontSize: 8.6,
    fontWeight: '700',
    color: colors.navy,
    textAlign: 'center',
    lineHeight: 11,
  },
  row2: { flexDirection: 'row', gap: 10 },
  label: { fontSize: 11.5, fontWeight: '700', color: colors.navy, marginBottom: 5 },
  req: { color: colors.danger },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radii.md,
    height: 44,
    paddingHorizontal: 10,
    backgroundColor: colors.white,
  },
  input: { flex: 1, fontSize: 12.5, color: colors.navy, paddingVertical: 0 },
  inputText: { flex: 1, fontSize: 12.5, color: colors.navy, fontWeight: '600' },
  rupee: { fontSize: 14, fontWeight: '800', color: colors.navy, marginRight: 5 },
  docCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: 'hidden',
    marginTop: 12,
    ...shadows.soft,
  },
  docHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.bluePrimary,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  docHeaderText: { color: colors.white, fontSize: 14.5, fontWeight: '800' },
  docRow: { flexDirection: 'row', paddingVertical: 12 },
  docItem: { flex: 1, alignItems: 'center', gap: 5 },
  docItemBorder: { borderRightWidth: 1, borderRightColor: colors.borderLight },
  docLabel: { fontSize: 10.5, fontWeight: '700', color: colors.navy, textAlign: 'center', lineHeight: 13 },
  trustBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.greenTint,
    borderRadius: radii.md,
    paddingVertical: 9,
    paddingHorizontal: 6,
    marginTop: 10,
  },
  trustItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  trustLabel: { fontSize: 10, fontWeight: '700', color: colors.navy, lineHeight: 12.5 },
  trustDiv: { width: 1, height: 22, backgroundColor: '#BDE5D4' },
  tcText: { fontSize: 11, color: colors.textSecondary, textAlign: 'center', marginTop: 10 },
  tcLink: { color: colors.bluePrimary, fontWeight: '700' },
  modalBg: { flex: 1, backgroundColor: 'rgba(11,34,83,0.45)', justifyContent: 'center', padding: 28 },
  modalCard: { backgroundColor: colors.white, borderRadius: radii.lg, padding: 16, maxHeight: 380 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: colors.navy, marginBottom: 10 },
  modalItem: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.borderLight },
  modalItemText: { fontSize: 15, fontWeight: '600', color: colors.navy },
});

