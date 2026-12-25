import React, { useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  Animated,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { calculateEmi, formatINR } from '../../services/calculators';
import { colors, gradients } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

export default function EmiCalculatorScreen({ navigation }) {
  const [amount, setAmount] = useState(2000000);
  const [rate, setRate] = useState(8.5);
  const [tenure, setTenure] = useState(20);
  const [showAllRows, setShowAllRows] = useState(false);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const triggerSummaryPulse = () => {
    Animated.sequence([
      Animated.timing(pulseAnim, { toValue: 1.03, duration: 130, useNativeDriver: true }),
      Animated.timing(pulseAnim, { toValue: 1, duration: 160, useNativeDriver: true }),
    ]).start();
  };

  const result = useMemo(() => calculateEmi(amount, rate, tenure), [amount, rate, tenure]);
  const visibleRows = showAllRows ? result.schedule : result.schedule.slice(0, 3);

  return (
    <ScreenShell hasTabBar>
      <BrandHeader
        showBack
        onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('HomeTab'))}
        showHome
        onHome={() => navigation.navigate('HomeTab')}
      />

      {/* Hero Title + Illustration */}
      <View style={styles.heroRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.titleNavy}>Loan EMI</Text>
          <Text style={styles.titleTeal}>Calculator</Text>
          <Text style={styles.subtitle}>Plan your loan with ease</Text>
        </View>
        <Image
          source={require('../../../assets/illustrations/emi-art.png')}
          style={styles.heroImg}
          resizeMode="contain"
        />
      </View>

      {/* Sliders Card */}
      <View style={styles.card}>
        {/* Loan Amount */}
        <View style={styles.sliderBlock}>
          <View style={styles.rowBetween}>
            <View style={styles.labelRow}>
              <View style={styles.iconCircle}>
                <MaterialCommunityIcons name="sack" size={16} color={colors.white} />
              </View>
              <Text style={styles.label}>Loan Amount</Text>
            </View>
            <View style={styles.valueBox}>
              <Text style={styles.valueText}>{formatINR(amount)}</Text>
            </View>
          </View>
          <Slider
            style={styles.slider}
            minimumValue={100000}
            maximumValue={50000000}
            step={50000}
            value={amount}
            onValueChange={setAmount}
            minimumTrackTintColor={colors.bluePrimary}
            maximumTrackTintColor="#DCE6F5"
            thumbTintColor={colors.bluePrimary}
          />
          <View style={styles.rowBetween}>
            <Text style={styles.rangeText}>₹ 1 Lakh</Text>
            <Text style={styles.rangeText}>₹ 5 Crore</Text>
          </View>
        </View>

        {/* Interest Rate */}
        <View style={styles.sliderBlock}>
          <View style={styles.rowBetween}>
            <View style={styles.labelRow}>
              <View style={styles.iconCircle}>
                <Text style={styles.pctIcon}>%</Text>
              </View>
              <Text style={styles.label}>Interest Rate (p.a.)</Text>
            </View>
            <View style={styles.valueBox}>
              <Text style={styles.valueText}>{rate.toFixed(2)} %</Text>
            </View>
          </View>
          <Slider
            style={styles.slider}
            minimumValue={6}
            maximumValue={16}
            step={0.1}
            value={rate}
            onValueChange={(v) => setRate(Math.round(v * 100) / 100)}
            minimumTrackTintColor={colors.bluePrimary}
            maximumTrackTintColor="#DCE6F5"
            thumbTintColor={colors.bluePrimary}
          />
          <View style={styles.rowBetween}>
            <Text style={styles.rangeText}>6%</Text>
            <Text style={styles.rangeText}>16%</Text>
          </View>
        </View>

        {/* Tenure */}
        <View style={[styles.sliderBlock, { marginBottom: 0 }]}>
          <View style={styles.rowBetween}>
            <View style={styles.labelRow}>
              <Ionicons name="calendar" size={20} color={colors.bluePrimary} />
              <Text style={styles.label}>Tenure</Text>
            </View>
            <View style={styles.valueBox}>
              <Text style={styles.valueText}>{tenure} Years</Text>
              <Ionicons name="chevron-down" size={14} color={colors.navy} style={{ marginLeft: 4 }} />
            </View>
          </View>
          <Slider
            style={styles.slider}
            minimumValue={1}
            maximumValue={30}
            step={1}
            value={tenure}
            onValueChange={setTenure}
            minimumTrackTintColor={colors.bluePrimary}
            maximumTrackTintColor="#DCE6F5"
            thumbTintColor={colors.bluePrimary}
          />
          <View style={styles.rowBetween}>
            <Text style={styles.rangeText}>1 Year</Text>
            <Text style={styles.rangeText}>30 Years</Text>
          </View>
        </View>
      </View>

      {/* Summary Strip */}
      <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
      <LinearGradient
        colors={gradients.summaryStrip}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.summaryStrip}
      >
        <LinearGradient colors={gradients.emiPill} style={styles.emiPill}>
          <Text style={styles.emiPillLabel}>Monthly EMI</Text>
          <Text style={styles.emiPillValue}>{formatINR(result.emi)}</Text>
        </LinearGradient>

        <View style={styles.summaryCol}>
          <Text style={styles.summaryLabel}>Total Interest</Text>
          <Text style={styles.summaryValue}>{formatINR(result.totalInterest)}</Text>
        </View>

        <View style={styles.summaryDivider} />

        <View style={styles.summaryCol}>
          <Text style={styles.summaryLabel}>Total Repayment</Text>
          <Text style={styles.summaryValue}>{formatINR(result.totalPayment)}</Text>
        </View>
      </LinearGradient>
      </Animated.View>

      {/* Repayment Schedule Table */}
      <View style={styles.card}>
        <View style={[styles.rowBetween, { marginBottom: 10 }]}>
          <View style={styles.labelRow}>
            <Ionicons name="bar-chart" size={18} color={colors.bluePrimary} />
            <Text style={styles.sectionTitle}>Repayment Schedule</Text>
          </View>
          <TouchableOpacity
            style={styles.viewDetailsBtn}
            onPress={() => setShowAllRows((v) => !v)}
          >
            <Text style={styles.viewDetailsText}>{showAllRows ? 'Show Less' : 'View Details'}</Text>
            <Ionicons name={showAllRows ? 'chevron-up' : 'arrow-forward'} size={13} color={colors.navy} />
          </TouchableOpacity>
        </View>

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.th, { flex: 0.7 }]}>Year</Text>
            <Text style={[styles.th, { flex: 1.1 }]}>Principal (₹)</Text>
            <Text style={[styles.th, { flex: 1.1 }]}>Interest (₹)</Text>
            <Text style={[styles.th, { flex: 1.2 }]}>Balance (₹)</Text>
          </View>
          {visibleRows.map((row, idx) => (
            <View key={row.year} style={[styles.tableRow, idx % 2 === 1 && styles.tableRowAlt]}>
              <Text style={[styles.td, { flex: 0.7, fontWeight: '700' }]}>{row.year}</Text>
              <Text style={[styles.td, { flex: 1.1 }]}>{formatINR(row.principal)}</Text>
              <Text style={[styles.td, { flex: 1.1 }]}>{formatINR(row.interest)}</Text>
              <Text style={[styles.td, { flex: 1.2 }]}>{formatINR(row.balance)}</Text>
            </View>
          ))}
          {!showAllRows && result.schedule.length > 3 && (
            <View style={styles.tableRow}>
              <Text style={[styles.td, { flex: 0.7 }]}>…</Text>
              <Text style={[styles.td, { flex: 1.1 }]}>…</Text>
              <Text style={[styles.td, { flex: 1.1 }]}>…</Text>
              <Text style={[styles.td, { flex: 1.2 }]}>…</Text>
            </View>
          )}
        </View>
      </View>

      {/* Calculate EMI CTA */}
      <GradientButton
        title="Calculate EMI"
        onPress={triggerSummaryPulse}
        leftIcon={<Ionicons name="calculator" size={20} color={colors.white} />}
        style={{ marginTop: 14 }}
      />

      {/* Balance Transfer Savings Estimator */}
      <View style={[styles.card, { marginTop: 12, backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
        <View style={styles.labelRow}>
          <Ionicons name="swap-horizontal" size={18} color="#065F46" />
          <Text style={[styles.sectionTitle, { color: '#065F46' }]}>Balance Transfer Savings</Text>
        </View>
        <Text style={{ fontSize: 12, color: '#047857', marginTop: 4 }}>
          If your existing loan rate is 1.5% higher ({(Number(rate) + 1.5).toFixed(2)}% vs {rate}%), switching saves:
        </Text>
        <Text style={{ fontSize: 20, fontWeight: '900', color: '#065F46', marginTop: 6 }}>
          {(() => {
            const p = result.principal;
            const n = Math.max(1, Number(tenureYears) * 12);
            const rHigh = (Number(rate) + 1.5) / 12 / 100;
            const powH = Math.pow(1 + rHigh, n);
            const highEmi = p > 0 ? Math.round((p * rHigh * powH) / (powH - 1)) : 0;
            const saved = Math.max(0, highEmi * n - result.totalPayment);
            return formatINR(saved);
          })()} in interest
        </Text>
        <TouchableOpacity
          style={{ marginTop: 8, alignSelf: 'flex-start', backgroundColor: '#065F46', paddingHorizontal: 12, paddingVertical: 7, borderRadius: radii.sm }}
          onPress={() => navigation.navigate('ApplyLoan', { preselectedLoan: 'Balance Transfer' })}
        >
          <Text style={{ color: colors.white, fontSize: 12, fontWeight: '800' }}>Apply for Balance Transfer →</Text>
        </TouchableOpacity>
      </View>

      {/* Footer trust pill */}
      <View style={styles.trustPill}>
        <Ionicons name="shield-checkmark" size={16} color={colors.bluePrimary} />
        <Text style={styles.trustText}>100% Secure &amp; Trusted</Text>
        <View style={styles.trustDiv} />
        <Text style={styles.trustText}>Get the best loan, always</Text>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  titleNavy: {
    fontSize: 28,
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
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.textSecondary,
    marginTop: 4,
  },
  heroImg: {
    width: 148,
    height: 112,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 14,
    marginTop: 12,
    ...shadows.card,
  },
  sliderBlock: {
    marginBottom: 14,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.bluePrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pctIcon: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  label: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.navy,
  },
  valueBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: '#FAFDFE',
  },
  valueText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.navy,
  },
  slider: {
    width: '100%',
    height: 30,
    marginTop: 4,
  },
  rangeText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: '#C5E9EE',
    padding: 10,
    marginTop: 12,
    ...shadows.soft,
  },
  emiPill: {
    flex: 1.15,
    borderRadius: radii.md,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  emiPillLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  emiPillValue: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.gold,
    marginTop: 2,
  },
  summaryCol: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  summaryLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  summaryValue: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.navy,
    marginTop: 3,
  },
  summaryDivider: {
    width: 1,
    height: 34,
    backgroundColor: '#B8D5E8',
  },
  sectionTitle: {
    fontSize: 15.5,
    fontWeight: '800',
    color: colors.navy,
  },
  viewDetailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  viewDetailsText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.navy,
  },
  table: {
    borderRadius: radii.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#0A3E99',
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  th: {
    color: colors.white,
    fontSize: 11.2,
    fontWeight: '700',
    textAlign: 'center',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    backgroundColor: colors.white,
  },
  tableRowAlt: {
    backgroundColor: '#F4F9FF',
  },
  td: {
    fontSize: 11.5,
    color: colors.navy,
    textAlign: 'center',
  },
  trustPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.blueTint,
    borderRadius: radii.pill,
    paddingVertical: 9,
    paddingHorizontal: 14,
    marginTop: 12,
  },
  trustText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: colors.navy,
  },
  trustDiv: {
    width: 1,
    height: 14,
    backgroundColor: colors.divider,
  },
});

