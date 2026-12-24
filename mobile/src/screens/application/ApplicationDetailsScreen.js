import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Switch,
  Image,
  StyleSheet,
  Modal,
  FlatList,
  Alert,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { api } from '../../services/api';
import { useApplications } from '../../services/applicationsContext';
import { colors } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

const MARITAL_OPTIONS = ['Single', 'Married', 'Divorced', 'Widowed'];
const EMPLOYMENT_TYPES = ['Salaried', 'Self-Employed', 'Business Owner', 'Professional'];
const PROPERTY_TYPES = ['Residential Flat', 'Independent House', 'Commercial Property', 'Plot / Land'];
const NATIONALITIES = ['Indian', 'NRI', 'Other'];

const STEPPER = [
  { num: 1, label: 'Loan Type', state: 'done' },
  { num: 2, label: 'Personal &\nFinancial Details', state: 'active' },
  { num: 3, label: 'Property Details', state: 'pending' },
  { num: 4, label: 'Review & Submit', state: 'pending' },
];

export default function ApplicationDetailsScreen({ navigation, route }) {
  const { addApplication } = useApplications();
  const draft = route.params?.draft || {};

  const formatDob = (text) => {
    const digits = text.replace(/\D/g, '').slice(0, 8);
    if (digits.length <= 2) return digits;
    if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  };

  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('Male');
  const [maritalStatus, setMaritalStatus] = useState('');
  const [nationality, setNationality] = useState('Indian');
  const [employmentType, setEmploymentType] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [designation, setDesignation] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [propertyValue, setPropertyValue] = useState('');
  const [hasExistingEmi, setHasExistingEmi] = useState(true);
  const [existingEmiAmt, setExistingEmiAmt] = useState('');
  const [picker, setPicker] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const pickerConfig = {
    marital: { title: 'Marital Status', data: MARITAL_OPTIONS, onSelect: setMaritalStatus },
    nationality: { title: 'Nationality', data: NATIONALITIES, onSelect: setNationality },
    employment: { title: 'Employment Type', data: EMPLOYMENT_TYPES, onSelect: setEmploymentType },
    property: { title: 'Property Type', data: PROPERTY_TYPES, onSelect: setPropertyType },
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    let refNo = `LS${new Date().getFullYear()}${String(Math.floor(100000 + Math.random() * 899999))}`;
    try {
      // Sends directly to your existing POST /api/leads endpoint (triggers Telegram alert!)
      const numericAmount = String(draft.amount || '500000').replace(/[^0-9.]/g, '') || '500000';
      const res = await api.submitLead({
        fullName: draft.fullName || 'Mobile Applicant',
        email: draft.email || '',
        phone: draft.phone || '0000000000',
        loanAmount: numericAmount,
        purpose: draft.loanType || 'Home Loan',
        city: '',
        pincode: '000000',
        employment: employmentType || '',
        promoCode: '',
      });
      if (res?.leadId) {
        refNo = `LS${new Date().getFullYear()}${String(res.leadId).padStart(6, '0')}`;
      }
      addApplication({ id: refNo, loanType: draft.loanType || 'Home Loan', amount: draft.amount || '₹ 5,00,000' });
    } catch {
      addApplication({ id: refNo, loanType: draft.loanType || 'Home Loan', amount: draft.amount || '₹ 5,00,000' });
      Alert.alert('Saved Locally', 'Unable to reach the server right now. Your enquiry is saved in My Applications.');
    } finally {
      setSubmitting(false);
    }

    navigation.navigate('EnquiryTracking', {
      refNo,
      loanCategory: draft.loanType || 'Home Loan',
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

      <View style={styles.heroRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.titleNavy}>Personal &amp;</Text>
          <Text style={styles.titleTeal}>Financial Details</Text>
          <Text style={styles.subtitle}>Help us understand your profile for a faster approval</Text>
        </View>
        <Image
          source={require('../../../assets/illustrations/details-art.png')}
          style={styles.heroImg}
          resizeMode="contain"
        />
      </View>

      {/* 4-Step Progress Stepper */}
      <View style={styles.stepperCard}>
        {STEPPER.map((s, idx) => (
          <View key={s.num} style={styles.stepItem}>
            {idx < STEPPER.length - 1 && (
              <View style={[styles.stepLine, s.state === 'done' && { backgroundColor: colors.bluePrimary }]} />
            )}
            <View
              style={[
                styles.stepDot,
                s.state === 'done' && { backgroundColor: colors.tealPrimary },
                s.state === 'active' && { backgroundColor: colors.bluePrimary },
              ]}
            >
              {s.state === 'done' ? (
                <Ionicons name="checkmark" size={14} color={colors.white} />
              ) : (
                <Text style={styles.stepNum}>{s.num}</Text>
              )}
            </View>
            <Text style={[styles.stepLabel, s.state === 'active' && styles.stepLabelActive]}>
              {s.label}
            </Text>
          </View>
        ))}
      </View>

      {/* Personal Information */}
      <View style={styles.card}>
        <View style={styles.sectionHead}>
          <Ionicons name="person" size={17} color={colors.bluePrimary} />
          <Text style={styles.sectionTitle}>Personal Information</Text>
        </View>
        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Date of Birth <Text style={styles.req}>*</Text></Text>
            <View style={styles.inputBox}>
              <Ionicons name="calendar-outline" size={15} color={colors.navy} style={{ marginRight: 6 }} />
              <TextInput
                style={styles.input}
                value={dob}
                onChangeText={(t) => setDob(formatDob(t))}
                placeholder="DD/MM/YYYY"
                placeholderTextColor={colors.textPlaceholder}
                keyboardType="numeric"
                maxLength={10}
              />
            </View>
          </View>
          <View style={{ flex: 1.08 }}>
            <Text style={styles.label}>Gender <Text style={styles.req}>*</Text></Text>
            <View style={styles.genderRow}>
              {['Male', 'Female', 'Other'].map((g) => (
                <TouchableOpacity key={g} style={styles.radioItem} onPress={() => setGender(g)}>
                  <View style={[styles.radioOuter, gender === g && styles.radioOuterActive]}>
                    {gender === g && <View style={styles.radioInner} />}
                  </View>
                  <Text style={styles.radioText}>{g}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        <View style={[styles.row2, { marginTop: 10 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Marital Status <Text style={styles.req}>*</Text></Text>
            <TouchableOpacity style={styles.inputBox} onPress={() => setPicker('marital')}>
              <Ionicons name="people-outline" size={15} color={colors.navy} style={{ marginRight: 6 }} />
              <Text style={[styles.inputText, !maritalStatus && { color: colors.textPlaceholder }]}>
                {maritalStatus || 'Select Status'}
              </Text>
              <Ionicons name="chevron-down" size={15} color={colors.navy} />
            </TouchableOpacity>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Nationality <Text style={styles.req}>*</Text></Text>
            <TouchableOpacity style={styles.inputBox} onPress={() => setPicker('nationality')}>
              <Ionicons name="globe-outline" size={15} color={colors.navy} style={{ marginRight: 6 }} />
              <Text style={styles.inputText}>{nationality}</Text>
              <Ionicons name="chevron-down" size={15} color={colors.navy} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Employment Details */}
      <View style={styles.card}>
        <View style={styles.sectionHead}>
          <Ionicons name="briefcase" size={17} color={colors.bluePrimary} />
          <Text style={styles.sectionTitle}>Employment Details</Text>
        </View>
        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Employment Type <Text style={styles.req}>*</Text></Text>
            <TouchableOpacity style={styles.inputBox} onPress={() => setPicker('employment')}>
              <Text style={[styles.inputText, !employmentType && { color: colors.textPlaceholder }]}>
                {employmentType || 'Select Type'}
              </Text>
              <Ionicons name="chevron-down" size={15} color={colors.navy} />
            </TouchableOpacity>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Monthly Income <Text style={styles.req}>*</Text></Text>
            <View style={styles.inputBox}>
              <Text style={styles.rupee}>₹</Text>
              <TextInput
                style={styles.input}
                value={monthlyIncome}
                onChangeText={setMonthlyIncome}
                placeholder="Enter Monthly Income"
                placeholderTextColor={colors.textPlaceholder}
                keyboardType="numeric"
              />
            </View>
          </View>
        </View>
        <View style={[styles.row2, { marginTop: 10 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Company Name <Text style={styles.req}>*</Text></Text>
            <View style={styles.inputBox}>
              <Ionicons name="business-outline" size={15} color={colors.navy} style={{ marginRight: 6 }} />
              <TextInput
                style={styles.input}
                value={companyName}
                onChangeText={setCompanyName}
                placeholder="Enter Company Name"
                placeholderTextColor={colors.textPlaceholder}
              />
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Designation <Text style={styles.req}>*</Text></Text>
            <View style={styles.inputBox}>
              <Ionicons name="person-outline" size={15} color={colors.navy} style={{ marginRight: 6 }} />
              <TextInput
                style={styles.input}
                value={designation}
                onChangeText={setDesignation}
                placeholder="Enter Designation"
                placeholderTextColor={colors.textPlaceholder}
              />
            </View>
          </View>
        </View>
      </View>

      {/* Property Details */}
      <View style={styles.card}>
        <View style={styles.sectionHead}>
          <Ionicons name="home" size={17} color={colors.bluePrimary} />
          <Text style={styles.sectionTitle}>Property Details <Text style={styles.sectionSub}>(For Home Loan / LAP)</Text></Text>
        </View>
        <View style={styles.row2}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Property Type <Text style={styles.req}>*</Text></Text>
            <TouchableOpacity style={styles.inputBox} onPress={() => setPicker('property')}>
              <Text style={[styles.inputText, !propertyType && { color: colors.textPlaceholder }]} numberOfLines={1}>
                {propertyType || 'Select Property Type'}
              </Text>
              <Ionicons name="chevron-down" size={15} color={colors.navy} />
            </TouchableOpacity>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Property Value (₹) <Text style={styles.req}>*</Text></Text>
            <View style={styles.inputBox}>
              <Text style={styles.rupee}>₹</Text>
              <TextInput
                style={styles.input}
                value={propertyValue}
                onChangeText={setPropertyValue}
                placeholder="Enter Property Value"
                placeholderTextColor={colors.textPlaceholder}
                keyboardType="numeric"
              />
            </View>
          </View>
        </View>
      </View>

      {/* Existing Financial Obligations */}
      <View style={styles.card}>
        <View style={styles.sectionHead}>
          <MaterialCommunityIcons name="wallet" size={17} color={colors.bluePrimary} />
          <Text style={styles.sectionTitle}>Existing Financial Obligations</Text>
        </View>
        <View style={styles.row2}>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <Text style={styles.label}>Existing EMIs (if any)</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Switch
                value={hasExistingEmi}
                onValueChange={setHasExistingEmi}
                trackColor={{ false: '#CBD5E1', true: colors.bluePrimary }}
                thumbColor={colors.white}
              />
              <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.navy }}>
                {hasExistingEmi ? 'Yes' : 'No'}
              </Text>
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Total Monthly EMI (₹)</Text>
            <View style={styles.inputBox}>
              <Text style={styles.rupee}>₹</Text>
              <TextInput
                style={styles.input}
                value={existingEmiAmt}
                onChangeText={setExistingEmiAmt}
                editable={hasExistingEmi}
                placeholder="Enter EMI Amount"
                placeholderTextColor={colors.textPlaceholder}
                keyboardType="numeric"
              />
            </View>
          </View>
        </View>
      </View>

      {/* Green Security Strip */}
      <View style={styles.secureStrip}>
        <Ionicons name="shield-checkmark" size={18} color={colors.tealPrimary} />
        <Text style={styles.secureText}>Your information is safe and secure with us</Text>
      </View>

      <GradientButton
        title="Continue to Next Step"
        onPress={handleSubmit}
        loading={submitting}
        leftIcon={<Ionicons name="arrow-forward-circle" size={20} color={colors.white} />}
        style={{ marginTop: 10 }}
      />

      {/* Reusable Picker Modal */}
      <Modal visible={Boolean(picker)} transparent animationType="fade" onRequestClose={() => setPicker(null)}>
        <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setPicker(null)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{picker ? pickerConfig[picker].title : ''}</Text>
            <FlatList
              data={picker ? pickerConfig[picker].data : []}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.modalItem}
                  onPress={() => {
                    pickerConfig[picker].onSelect(item);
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
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 8 },
  titleNavy: { fontSize: 25, fontWeight: '800', color: colors.navy, lineHeight: 28 },
  titleTeal: { fontSize: 26, fontWeight: '800', color: colors.tealPrimary, lineHeight: 30 },
  subtitle: { fontSize: 12.2, fontWeight: '500', color: colors.textSecondary, marginTop: 4 },
  heroImg: { width: 128, height: 100 },
  stepperCard: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingVertical: 10,
    paddingHorizontal: 6,
    marginBottom: 8,
    ...shadows.soft,
  },
  stepItem: { flex: 1, alignItems: 'center', position: 'relative' },
  stepLine: {
    position: 'absolute',
    top: 12,
    left: '50%',
    right: '-50%',
    height: 2.5,
    backgroundColor: '#DCE6F5',
    zIndex: 0,
  },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  stepNum: { color: colors.white, fontSize: 12, fontWeight: '800' },
  stepLabel: { fontSize: 9.2, color: colors.textSecondary, fontWeight: '600', textAlign: 'center', marginTop: 4 },
  stepLabelActive: { color: colors.navy, fontWeight: '800' },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 12,
    marginTop: 8,
    ...shadows.soft,
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: colors.navy },
  sectionSub: { fontSize: 11.5, fontWeight: '600', color: colors.textSecondary },
  row2: { flexDirection: 'row', gap: 9 },
  label: { fontSize: 11, fontWeight: '700', color: colors.navy, marginBottom: 4 },
  req: { color: colors.danger },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.1,
    borderColor: colors.border,
    borderRadius: 9,
    height: 38,
    paddingHorizontal: 9,
    backgroundColor: colors.white,
  },
  input: { flex: 1, fontSize: 12, color: colors.navy, paddingVertical: 0 },
  inputText: { flex: 1, fontSize: 11.5, color: colors.navy, fontWeight: '600' },
  rupee: { fontSize: 13, fontWeight: '800', color: colors.navy, marginRight: 4 },
  genderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 38, flexWrap: 'wrap', gap: 2 },
  radioItem: { flexDirection: 'row', alignItems: 'center', gap: 2.5 },
  radioOuter: {
    width: 13.5,
    height: 13.5,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.bluePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: { borderColor: colors.bluePrimary },
  radioInner: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.bluePrimary },
  radioText: { fontSize: 9.8, fontWeight: '600', color: colors.navy },
  secureStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.greenTint,
    borderRadius: radii.md,
    paddingVertical: 9,
    marginTop: 10,
  },
  secureText: { fontSize: 12.5, fontWeight: '700', color: colors.navy },
  modalBg: { flex: 1, backgroundColor: 'rgba(11,34,83,0.45)', justifyContent: 'center', padding: 28 },
  modalCard: { backgroundColor: colors.white, borderRadius: radii.lg, padding: 16, maxHeight: 340 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: colors.navy, marginBottom: 10 },
  modalItem: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.borderLight },
  modalItemText: { fontSize: 15, fontWeight: '600', color: colors.navy },
});

