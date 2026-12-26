import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { colors } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

const QUESTIONS = [
  {
    key: 'foir',
    title: '1. Monthly EMIs vs. Income',
    options: [
      { label: 'Under 30% of income', pts: 20 },
      { label: '30% – 50% of income', pts: 12 },
      { label: 'Above 50% of income', pts: 4 },
    ],
  },
  {
    key: 'repay',
    title: '2. Past EMI / Card Repayment Track',
    options: [
      { label: 'Always paid on time', pts: 25 },
      { label: '1–2 minor delays (>6m ago)', pts: 14 },
      { label: 'Recent missed payments', pts: 3 },
    ],
  },
  {
    key: 'util',
    title: '3. Credit Card Limit Usage',
    options: [
      { label: 'Below 30% (or no cards)', pts: 20 },
      { label: '30% – 60% used', pts: 12 },
      { label: 'Over 60% maxed out', pts: 5 },
    ],
  },
  {
    key: 'stability',
    title: '4. Job / Business Vintage',
    options: [
      { label: '2+ years steady income', pts: 20 },
      { label: '1 – 2 years', pts: 13 },
      { label: 'Under 1 year', pts: 6 },
    ],
  },
  {
    key: 'docs',
    title: '5. KYC & Income Docs Ready',
    options: [
      { label: 'PAN, Aadhaar, Bank Stmt & Slips/ITR ready', pts: 15 },
      { label: 'Partially ready', pts: 8 },
      { label: 'Not yet collected', pts: 2 },
    ],
  },
];

export default function LoanReadinessScreen({ navigation }) {
  const [answers, setAnswers] = useState({
    foir: 20,
    repay: 25,
    util: 20,
    stability: 20,
    docs: 15,
  });

  const score = Object.values(answers).reduce((s, v) => s + Number(v || 0), 0);
  const tier = score >= 80
    ? { label: 'Strong Readiness', color: '#0A7A49', bg: '#E3F8EE', tip: 'Your profile looks well-positioned for competitive bank/NBFC offers.' }
    : score >= 55
      ? { label: 'Moderate Readiness', color: '#B45309', bg: '#FEF3C7', tip: 'Reducing card usage below 30% or closing small EMIs can improve approval odds.' }
      : { label: 'Needs Preparation', color: '#DC2626', bg: '#FDECEC', tip: 'Keep repayments on time for 3–6 months and prepare income documents before applying.' };

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} showHome onHome={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })} />
      <Text style={styles.title}>Loan Readiness Score</Text>
      <Text style={styles.sub}>Educational 5-point self-check (not an official credit bureau pull)</Text>

      <View style={[styles.scoreCard, { backgroundColor: tier.bg }]}>
        <Text style={[styles.scoreNum, { color: tier.color }]}>{score} / 100</Text>
        <Text style={[styles.scoreTier, { color: tier.color }]}>{tier.label}</Text>
        <Text style={styles.scoreTip}>{tier.tip}</Text>
      </View>

      {QUESTIONS.map((q) => (
        <View key={q.key} style={styles.qCard}>
          <Text style={styles.qTitle}>{q.title}</Text>
          <View style={styles.optWrap}>
            {q.options.map((opt) => {
              const active = answers[q.key] === opt.pts;
              return (
                <TouchableOpacity
                  key={opt.label}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setAnswers((prev) => ({ ...prev, [q.key]: opt.pts }))}
                >
                  <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}

      <GradientButton
        title="Apply for Loan Now"
        onPress={() => navigation.navigate('ApplyLoan')}
        leftIcon={<Ionicons name="arrow-forward-circle" size={20} color={colors.white} />}
        style={{ marginTop: 8, marginBottom: 16 }}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 23, fontWeight: '800', color: colors.navy, marginTop: 6 },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 2, marginBottom: 12 },
  scoreCard: { borderRadius: radii.lg, padding: 16, alignItems: 'center', marginBottom: 12, ...shadows.soft },
  scoreNum: { fontSize: 32, fontWeight: '900' },
  scoreTier: { fontSize: 14, fontWeight: '800', marginTop: 2 },
  scoreTip: { fontSize: 12, color: colors.navy, textAlign: 'center', marginTop: 6, lineHeight: 17 },
  qCard: { backgroundColor: colors.white, borderRadius: radii.md, padding: 12, borderWidth: 1, borderColor: colors.borderLight, marginBottom: 10 },
  qTitle: { fontSize: 13.5, fontWeight: '800', color: colors.navy, marginBottom: 8 },
  optWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0' },
  chipActive: { backgroundColor: colors.bluePrimary, borderColor: colors.bluePrimary },
  chipTxt: { fontSize: 11.5, fontWeight: '700', color: colors.navy },
  chipTxtActive: { color: colors.white },
});

