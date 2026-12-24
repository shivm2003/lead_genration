import React, { useState, useMemo, useRef } from 'react';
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
  Animated,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import InfoBanner from '../../components/InfoBanner';
import { calculateEligibility, formatINR } from '../../services/calculators';
import { colors, gradients } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

const TENURE_OPTIONS = [5, 10, 15, 20, 25, 30];
const RATE_OPTIONS = [7.5, 8.0, 8.5, 9.0, 9.5, 10.5, 11.5, 12.5];

export default function EligibilityCalculatorScreen({ navigation }) {
  const [income, setIncome] = useState('75000');
  const [existingEmis, setExistingEmis] = useState('10000');
  const [tenure, setTenure] = useState(20);
  const [rate, setRate] = useState(8.5);
  const [picker, setPicker] = useState(null); // 'tenure' | 'rate'
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const formatCommaInput = (raw) => {
    const digits = String(raw || '').replace(/[^\d]/g, '');
    if (!digits) return '';
    return new Intl.NumberFormat('en-IN').format(Number(digits));
  };

  const handlePulseResult = () => {
    Animated.sequence([
      Animated.timing(pulseAnim, { toValue: 1.03, duration: 130, useNativeDriver: true }),
      Animated.timing(pulseAnim, { toValue: 1, duration: 160, useNativeDriver: true }),
    ]).start();
  };

  const result = useMemo(
    () =>
      calculateEligibility(
        Number(income.replace(/[^\d.]/g, '')) || 0,
        Number(existingEmis.replace(/[^\d.]/g, '')) || 0,
        rate,
        tenure
      ),
    [income, existingEmis, rate, tenure]
  );

  return (
    <ScreenShell>
      <BrandHeader
        showBack
        onBack={() => navigation.goBack()}
        showHome
        onHome={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })}
      />

      {/* Title + Gauge Illustration */}
      <View style={styles.heroRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.titleNavy}>Loan Eligibility</Text>
          <Text style={styles.titleTeal}>Calculator</Text>
          <Text style={styles.subtitle}>
            Know your loan eligibility in just a few clicks
          </Text>
        </View>
        <Image
          source={require('../../../assets/illustrations/eligibility-art.png')}
          style={styles.heroImg}
          resizeMode="contain"
        />
      </View>

      {/* Form Card */}
      <View style={styles.card}>
        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Ionicons name="briefcase" size={18} color={colors.bluePrimary} />
            <Text style={styles.label}>Monthly Income</Text>
            <TouchableOpacity onPress={() => Alert.alert('Monthly Income', 'Enter your net monthly take-home salary or average monthly business income.')}>
              <Ionicons name="information-circle-outline" size={15} color={colors.bluePrimary} />
            </TouchableOpacity>
          </View>
          <View style={styles.moneyInput}>
            <Text style={styles.rupee}>₹</Text>
            <TextInput
              style={styles.input}
              value={formatCommaInput(income)}
              onChangeText={(t) => setIncome(t.replace(/[^\d]/g, ''))}
              keyboardType="numeric"
              placeholder="75,000"
              placeholderTextColor={colors.textPlaceholder}
            />
          </View>
        </View>

        <View style={styles.field}>
          <View style={styles.labelRow}>
            <FontAwesome5 name="coins" size={16} color="#EAB308" />
            <Text style={styles.label}>Existing EMIs (if any)</Text>
            <TouchableOpacity onPress={() => Alert.alert('Existing EMIs', 'Include total ongoing monthly EMIs across credit cards, car loans, or personal loans.')}>
              <Ionicons name="information-circle-outline" size={15} color={colors.bluePrimary} />
            </TouchableOpacity>
          </View>
          <View style={styles.moneyInput}>
            <Text style={styles.rupee}>₹</Text>
            <TextInput
              style={styles.input}
              value={formatCommaInput(existingEmis)}
              onChangeText={(t) => setExistingEmis(t.replace(/[^\d]/g, ''))}
              keyboardType="numeric"
              placeholder="10,000"
              placeholderTextColor={colors.textPlaceholder}
            />
          </View>
        </View>

        <View style={styles.dropRow}>
          <View style={styles.labelRow}>
            <Ionicons name="calendar" size={18} color={colors.bluePrimary} />
            <Text style={styles.label}>Loan Tenure</Text>
            <Ionicons name="information-circle-outline" size={14} color={colors.bluePrimary} />
          </View>
          <TouchableOpacity style={styles.dropdown} onPress={() => setPicker('tenure')}>
            <Text style={styles.dropdownText}>{tenure} Years</Text>
            <Ionicons name="chevron-down" size={16} color={colors.navy} />
          </TouchableOpacity>
        </View>

        <View style={[styles.dropRow, { marginBottom: 16 }]}>
          <View style={styles.labelRow}>
            <View style={styles.pctBadge}>
              <Text style={{ color: colors.white, fontSize: 11, fontWeight: '800' }}>%</Text>
            </View>
            <Text style={styles.label}>Interest Rate (p.a.)</Text>
            <Ionicons name="information-circle-outline" size={14} color={colors.bluePrimary} />
          </View>
          <TouchableOpacity style={styles.dropdown} onPress={() => setPicker('rate')}>
            <Text style={styles.dropdownText}>{rate.toFixed(2)} %</Text>
            <Ionicons name="chevron-down" size={16} color={colors.navy} />
          </TouchableOpacity>
        </View>

        <GradientButton
          title="Check Eligibility"
          onPress={handlePulseResult}
          leftIcon={<Ionicons name="calculator" size={20} color={colors.white} />}
        />
      </View>

      {/* Result Banner */}
      <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
      <LinearGradient
        colors={gradients.summaryStrip}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.resultCard}
      >
        <View style={styles.checkCircle}>
          <Ionicons name="checkmark" size={28} color={colors.white} />
        </View>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={styles.resultLabel}>Your Estimated Eligibility</Text>
          <Text style={styles.resultValue}>{formatINR(result.eligibleAmount)}</Text>
          <Text style={styles.resultCompact}>({result.compactLabel})</Text>
        </View>
        <View style={styles.resultDiv} />
        <View style={{ flex: 0.72, alignItems: 'center' }}>
          <Text style={styles.emiApproxLabel}>Your EMI (Approx.)</Text>
          <Text style={styles.emiApproxVal}>{formatINR(result.approxEmi)}</Text>
          <Text style={styles.emiApproxLabel}>per month</Text>
        </View>
      </LinearGradient>
      </Animated.View>

      {/* Key Highlights */}
      <View style={styles.highlightsHead}>
        <Ionicons name="star" size={18} color={colors.bluePrimary} />
        <Text style={styles.highlightsTitle}>Key Highlights</Text>
      </View>

      <View style={styles.grid4}>
        <View style={styles.highlightTile}>
          <Ionicons name="shield-checkmark" size={24} color={colors.bluePrimary} />
          <Text style={styles.highlightText}>{'Based on\nyour income'}</Text>
        </View>
        <View style={styles.highlightTile}>
          <FontAwesome5 name="handshake" size={20} color={colors.bluePrimary} />
          <Text style={styles.highlightText}>{'Includes\nexisting EMIs'}</Text>
        </View>
        <View style={styles.highlightTile}>
          <Ionicons name="trending-up" size={24} color={colors.bluePrimary} />
          <Text style={styles.highlightText}>{'Best loan\noptions for you'}</Text>
        </View>
        <View style={styles.highlightTile}>
          <Ionicons name="timer" size={24} color={colors.bluePrimary} />
          <Text style={styles.highlightText}>{'Quick &\nEasy'}</Text>
        </View>
      </View>

      <InfoBanner
        text="Note: This is an indicative estimate and may vary based on lender policies and your credit profile."
        tone="blue"
        style={{ marginTop: 12 }}
      />

      {/* Dropdown Picker Modal */}
      <Modal visible={Boolean(picker)} transparent animationType="fade" onRequestClose={() => setPicker(null)}>
        <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setPicker(null)}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {picker === 'tenure' ? 'Select Loan Tenure' : 'Select Interest Rate'}
            </Text>
            <FlatList
              data={picker === 'tenure' ? TENURE_OPTIONS : RATE_OPTIONS}
              keyExtractor={(item) => String(item)}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.modalItem}
                  onPress={() => {
                    if (picker === 'tenure') setTenure(item);
                    else setRate(item);
                    setPicker(null);
                  }}
                >
                  <Text style={styles.modalItemText}>
                    {picker === 'tenure' ? `${item} Years` : `${item.toFixed(2)} %`}
                  </Text>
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
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 10,
  },
  titleNavy: {
    fontSize: 27,
    fontWeight: '800',
    color: colors.navy,
    lineHeight: 31,
  },
  titleTeal: {
    fontSize: 29,
    fontWeight: '800',
    color: colors.tealPrimary,
    lineHeight: 33,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textSecondary,
    marginTop: 5,
    lineHeight: 18,
  },
  heroImg: {
    width: 136,
    height: 112,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 16,
    ...shadows.card,
  },
  field: {
    marginBottom: 12,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  label: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.navy,
  },
  moneyInput: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radii.md,
    height: 44,
    paddingHorizontal: 12,
  },
  rupee: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.navy,
    marginRight: 6,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: colors.navy,
  },
  dropRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  pctBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.bluePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 38,
    minWidth: 118,
    backgroundColor: '#FAFDFE',
  },
  dropdownText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.navy,
  },
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: '#C5E9EE',
    padding: 14,
    marginTop: 14,
    ...shadows.soft,
  },
  checkCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.greenWhatsApp,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  resultLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.navy,
  },
  resultValue: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.navy,
    marginTop: 2,
  },
  resultCompact: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  resultDiv: {
    width: 1,
    height: 52,
    backgroundColor: '#B8D5E8',
    marginHorizontal: 8,
  },
  emiApproxLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  emiApproxVal: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.navy,
    marginVertical: 2,
  },
  highlightsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 16,
    marginBottom: 8,
  },
  highlightsTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: colors.navy,
  },
  grid4: {
    flexDirection: 'row',
    gap: 8,
  },
  highlightTile: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 6,
    ...shadows.soft,
  },
  highlightText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: colors.navy,
    textAlign: 'center',
    lineHeight: 13.5,
  },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(11,34,83,0.45)',
    justifyContent: 'center',
    padding: 28,
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: 16,
    maxHeight: 340,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.navy,
    marginBottom: 10,
  },
  modalItem: {
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  modalItemText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.navy,
  },
});

