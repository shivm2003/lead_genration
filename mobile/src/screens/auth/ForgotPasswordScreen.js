import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import PhoneInput from '../../components/PhoneInput';
import InfoBanner from '../../components/InfoBanner';
import GradientButton from '../../components/GradientButton';
import { api } from '../../services/api';
import { colors } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

export default function ForgotPasswordScreen({ navigation }) {
  const [phone, setPhone] = useState('');
  const [step, setStep] = useState('request'); // 'request' | 'reset'
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSendReset = async () => {
    if (phone.length !== 10) {
      Alert.alert('Mobile Number Required', 'Please enter your registered 10-digit mobile number.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.forgotPassword({ phone });
      setStep('reset');
      Alert.alert(
        'Reset Code Requested',
        res.message || 'Please enter the 6-digit reset code provided by our team.'
      );
    } catch (err) {
      Alert.alert('Request Failed', err.message || 'Unable to process reset request.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!/^\d{6}$/.test(code)) {
      Alert.alert('Invalid Code', 'Please enter the 6-digit reset code.');
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert('Weak Password', 'New password must be at least 8 characters long.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.resetPassword({ phone, code, newPassword });
      Alert.alert('Password Updated', res.message || 'You can now sign in with your new password.', [
        { text: 'Go to Login', onPress: () => navigation.navigate('Login') },
      ]);
    } catch (err) {
      Alert.alert('Reset Failed', err.message || 'Could not verify reset code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />

      <View style={styles.heroRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.titleNavy}>Forgot</Text>
          <Text style={styles.titleTeal}>Password?</Text>
          <Text style={styles.subtitle}>
            Don’t worry! We’ll help you reset your password.
          </Text>
        </View>
        <View style={{ position: 'relative' }}>
          <Svg width={28} height={28} viewBox="0 0 28 28" style={{ position: 'absolute', left: -8, top: -6 }}>
            <Path d="M4,18 L12,12 M8,24 L15,20 M10,8 L14,2" stroke="#FBBF24" strokeWidth="3.2" strokeLinecap="round" />
          </Svg>
          <Image
            source={require('../../../assets/illustrations/forgot-art.png')}
            style={styles.heroImg}
            resizeMode="contain"
          />
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.labelRow}>
          <Ionicons name="phone-portrait" size={18} color={colors.bluePrimary} />
          <Text style={styles.label}>
            Mobile Number <Text style={styles.req}>*</Text>
          </Text>
        </View>
        <PhoneInput value={phone} onChangeText={setPhone} style={{ marginBottom: 14 }} />

        {step === 'request' ? (
          <>
            <InfoBanner
              title="How it works?"
              text="We generate a secure 6-digit reset code valid for 10 minutes to reset your password."
              tone="blue"
              style={{ marginBottom: 16 }}
            />
            <GradientButton
              title="Send Reset Link"
              onPress={handleSendReset}
              loading={loading}
              leftIcon={<Ionicons name="paper-plane" size={18} color={colors.white} />}
            />
          </>
        ) : (
          <>
            <View style={styles.labelRow}>
              <Ionicons name="key" size={16} color={colors.bluePrimary} />
              <Text style={styles.label}>6-Digit Reset Code <Text style={styles.req}>*</Text></Text>
            </View>
            <TextInput
              style={styles.input}
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
              placeholder="Enter 6-digit code"
              placeholderTextColor={colors.textPlaceholder}
              keyboardType="number-pad"
              maxLength={6}
            />

            <View style={[styles.labelRow, { marginTop: 10 }]}>
              <Ionicons name="lock-closed" size={16} color={colors.bluePrimary} />
              <Text style={styles.label}>New Password <Text style={styles.req}>*</Text></Text>
            </View>
            <View style={styles.passBox}>
              <TextInput
                style={styles.passInput}
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="At least 8 characters"
                placeholderTextColor={colors.textPlaceholder}
                secureTextEntry={!showPass}
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowPass((v) => !v)}>
                <Ionicons name={showPass ? 'eye-outline' : 'eye-off-outline'} size={19} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <GradientButton
              title="Reset Password"
              onPress={handleConfirmReset}
              loading={loading}
              style={{ marginTop: 14 }}
            />
            <TouchableOpacity style={styles.resendBtn} onPress={handleSendReset} disabled={loading}>
              <Text style={styles.resendText}>Resend Code</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      <View style={styles.footerRow}>
        <View style={styles.line} />
        <Text style={styles.footerText}>Remember your password? </Text>
        <TouchableOpacity onPress={() => navigation.navigate('Login')}>
          <Text style={styles.footerLink}>Login</Text>
        </TouchableOpacity>
        <View style={styles.line} />
      </View>

      <View style={styles.secureRow}>
        <Ionicons name="shield" size={18} color={colors.bluePrimary} />
        <Text style={styles.secureText}>Your information is safe and secure with us</Text>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, marginBottom: 18 },
  titleNavy: { fontSize: 30, fontWeight: '800', color: colors.navy, lineHeight: 34 },
  titleTeal: { fontSize: 30, fontWeight: '800', color: colors.tealPrimary, lineHeight: 34 },
  subtitle: { fontSize: 13.5, fontWeight: '500', color: colors.textSecondary, marginTop: 8, lineHeight: 19 },
  heroImg: { width: 132, height: 124, marginLeft: 8 },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 18,
    ...shadows.card,
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 7 },
  label: { fontSize: 14, fontWeight: '700', color: colors.navy },
  req: { color: colors.danger },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radii.md,
    height: 46,
    paddingHorizontal: 13,
    fontSize: 15,
    color: colors.navy,
    letterSpacing: 3,
    fontWeight: '700',
  },
  passBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radii.md,
    height: 46,
    paddingHorizontal: 13,
  },
  passInput: { flex: 1, fontSize: 14, color: colors.navy },
  resendBtn: { alignSelf: 'center', marginTop: 10 },
  resendText: { fontSize: 13, fontWeight: '700', color: colors.bluePrimary },
  footerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 22 },
  line: { flex: 1, height: 1, backgroundColor: colors.divider },
  footerText: { fontSize: 13, color: colors.textSecondary, marginLeft: 8 },
  footerLink: { fontSize: 13.5, fontWeight: '800', color: colors.bluePrimary, marginRight: 8 },
  secureRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 14 },
  secureText: { fontSize: 12.5, color: colors.textSecondary, fontWeight: '500' },
});
