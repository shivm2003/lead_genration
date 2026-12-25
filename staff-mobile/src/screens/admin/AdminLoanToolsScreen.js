import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Linking, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { useToast } from '../../components/ToastProvider';
import { SectionCard, formatINR, staffStyles } from '../../components/StaffUI';
import { useStaffAuth } from '../../services/staffAuthContext';
import { staffApi } from '../../services/staffApi';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

export default function AdminLoanToolsScreen({ navigation, route }) {
  const { token, user } = useStaffAuth();
  const toast = useToast();
  const lead = route.params?.lead || null;

  const [amount, setAmount] = useState(lead?.loanAmount ? String(lead.loanAmount) : '1500000');
  const [rate, setRate] = useState('9.25');
  const [tenureYears, setTenureYears] = useState('15');
  const [monthlyIncome, setMonthlyIncome] = useState('75000');
  const [existingEmi, setExistingEmi] = useState('0');

  const p = Math.max(0, Number(amount) || 0);
  const annualRate = Math.max(0.1, Number(rate) || 9.25);
  const n = Math.max(1, Math.round((Number(tenureYears) || 1) * 12));
  const r = annualRate / 12 / 100;
  const pow = Math.pow(1 + r, n);
  const emi = p > 0 ? Math.round((p * r * pow) / (pow - 1)) : 0;
  const totalPayable = emi * n;
  const totalInterest = Math.max(0, totalPayable - p);

  // Eligibility: max 50% FOIR minus existing EMIs
  const inc = Math.max(0, Number(monthlyIncome) || 0);
  const ext = Math.max(0, Number(existingEmi) || 0);
  const maxEmi = Math.max(0, inc * 0.5 - ext);
  const eligibleLoan = maxEmi > 0 ? Math.round((maxEmi * (pow - 1)) / (r * pow)) : 0;

  const shareQuoteOnWhatsApp = async () => {
    const msg = [
      `Hello ${lead?.fullName || 'Customer'},`,
      '',
      `Here is your ${lead?.loanType || 'Loan'} Estimate from Loan Solutions:`,
      `• Loan Amount: ${formatINR(p)}`,
      `• Indicative Rate: ${annualRate}% p.a.`,
      `• Tenure: ${tenureYears} Years`,
      `• Estimated Monthly EMI: ${formatINR(emi)}`,
      '',
      `For final bank offers & eligibility, contact ${user?.fullName || 'Loan Solutions'}.`,
    ].join('\n');

    if (lead?.id) {
      try {
        const res = await staffApi.logWhatsAppActivity(token, {
          leadId: lead.id,
          message: msg,
        });
        toast.show('Quote logged & opening WhatsApp', 'success');
        await Linking.openURL(res.waUrl);
        return;
      } catch (err) {
        Alert.alert('WhatsApp Error', err.message);
        return;
      }
    }
    const url = `https://wa.me/?text=${encodeURIComponent(msg)}`;
    await Linking.openURL(url);
  };

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />
      <Text style={styles.title}>EMI & Eligibility Calculator</Text>
      {lead ? <Text style={styles.sub}>Pre-filled for #{lead.id} · {lead.fullName} ({lead.loanType})</Text> : <Text style={styles.sub}>Instant on-call loan quote tool</Text>}

      <SectionCard title="EMI Calculator">
        <Text style={staffStyles.label}>Loan Amount (₹)</Text>
        <TextInput style={staffStyles.input} keyboardType="numeric" value={amount} onChangeText={setAmount} />
        <View style={staffStyles.row}>
          <View style={{ flex: 1 }}>
            <Text style={staffStyles.label}>Interest Rate (% p.a.)</Text>
            <TextInput style={staffStyles.input} keyboardType="decimal-pad" value={rate} onChangeText={setRate} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={staffStyles.label}>Tenure (Years)</Text>
            <TextInput style={staffStyles.input} keyboardType="numeric" value={tenureYears} onChangeText={setTenureYears} />
          </View>
        </View>

        <View style={styles.resultBox}>
          <Text style={styles.resLabel}>Estimated Monthly EMI</Text>
          <Text style={styles.resValue}>{formatINR(emi)} / mo</Text>
          <Text style={styles.resSub}>Total Interest: {formatINR(totalInterest)} · Total: {formatINR(totalPayable)}</Text>
        </View>
      </SectionCard>

      <SectionCard title="Quick Eligibility Estimator (50% FOIR)">
        <View style={staffStyles.row}>
          <View style={{ flex: 1 }}>
            <Text style={staffStyles.label}>Monthly Income (₹)</Text>
            <TextInput style={staffStyles.input} keyboardType="numeric" value={monthlyIncome} onChangeText={setMonthlyIncome} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={staffStyles.label}>Existing EMIs (₹)</Text>
            <TextInput style={staffStyles.input} keyboardType="numeric" value={existingEmi} onChangeText={setExistingEmi} />
          </View>
        </View>
        <View style={[styles.resultBox, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
          <Text style={[styles.resLabel, { color: '#065F46' }]}>Estimated Eligible Loan</Text>
          <Text style={[styles.resValue, { color: '#065F46' }]}>{formatINR(eligibleLoan)}</Text>
          <Text style={[styles.resSub, { color: '#047857' }]}>Max comfortable EMI: {formatINR(Math.round(maxEmi))}/mo</Text>
        </View>
      </SectionCard>

      <GradientButton
        title="Share Quote on WhatsApp"
        onPress={shareQuoteOnWhatsApp}
        leftIcon={<Ionicons name="logo-whatsapp" size={18} color={colors.white} />}
        height={46}
        style={{ marginTop: 6 }}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 21, fontWeight: '900', color: colors.navy, marginTop: 4 },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 2, marginBottom: 8 },
  resultBox: { marginTop: 12, padding: 14, borderRadius: radii.md, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', alignItems: 'center' },
  resLabel: { fontSize: 11.5, fontWeight: '700', color: colors.bluePrimary },
  resValue: { fontSize: 24, fontWeight: '900', color: colors.navy, marginTop: 2 },
  resSub: { fontSize: 11, color: colors.textSecondary, marginTop: 4 },
});

