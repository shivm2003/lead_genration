import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, Image } from 'react-native';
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
  const [loading, setLoading] = useState(false);

  const handleSendReset = async () => {
    if (phone.length !== 10) {
      Alert.alert('Mobile Number Required', 'Please enter your registered 10-digit mobile number.');
      return;
    }
    setLoading(true);
    try {
      await api.forgotPassword({ phone });
      Alert.alert('Reset Link Sent', 'We have sent password reset instructions securely.');
    } catch {
      Alert.alert('Reset Request Received', 'Our team will guide you to reset your password securely.');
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

        <InfoBanner
          title="How it works?"
          text="We will send a link or guide you to reset your password securely."
          tone="blue"
          style={{ marginBottom: 16 }}
        />

        <GradientButton
          title="Send Reset Link"
          onPress={handleSendReset}
          loading={loading}
          leftIcon={<Ionicons name="paper-plane" size={18} color={colors.white} />}
        />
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
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 18,
  },
  titleNavy: {
    fontSize: 30,
    fontWeight: '800',
    color: colors.navy,
    lineHeight: 34,
  },
  titleTeal: {
    fontSize: 30,
    fontWeight: '800',
    color: colors.tealPrimary,
    lineHeight: 34,
  },
  subtitle: {
    fontSize: 13.5,
    fontWeight: '500',
    color: colors.textSecondary,
    marginTop: 8,
    lineHeight: 19,
  },
  heroImg: {
    width: 132,
    height: 124,
    marginLeft: 8,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 18,
    ...shadows.card,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 8,
  },
  label: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.navy,
  },
  req: { color: colors.danger },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 22,
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: colors.divider,
  },
  footerText: {
    fontSize: 13,
    color: colors.textSecondary,
    marginLeft: 8,
  },
  footerLink: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.bluePrimary,
    marginRight: 8,
  },
  secureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 14,
  },
  secureText: {
    fontSize: 12.5,
    color: colors.textSecondary,
    fontWeight: '500',
  },
});

