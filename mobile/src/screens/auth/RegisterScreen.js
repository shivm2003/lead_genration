import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import PhoneInput from '../../components/PhoneInput';
import GradientButton from '../../components/GradientButton';
import { useAuth } from '../../services/authContext';
import { colors } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

export default function RegisterScreen({ navigation }) {
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (!fullName.trim()) {
      Alert.alert('Full Name Required', 'Please enter your full name.');
      return;
    }
    if (phone.length !== 10) {
      Alert.alert('Mobile Number Required', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!email.includes('@')) {
      Alert.alert('Valid Email Required', 'Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      Alert.alert('Weak Password', 'Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Mismatch', 'Password and confirm password do not match.');
      return;
    }
    if (!accepted) {
      Alert.alert('Terms Required', 'Please agree to the Terms & Conditions and Privacy Policy.');
      return;
    }

    setLoading(true);
    try {
      await register({ fullName: fullName.trim(), phone, email: email.trim(), password });
    } catch (err) {
      Alert.alert('Registration Failed', err.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenShell>
      <BrandHeader showBack onBack={() => navigation.goBack()} />

      {/* Title + Checklist Illustration */}
      <View style={styles.heroRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.titleNavy}>Create Your</Text>
          <Text style={styles.titleTeal}>Account</Text>
          <Text style={styles.subtitle}>
            Take the first step towards your financial goals
          </Text>
        </View>
        <Image
          source={require('../../../assets/illustrations/register-art.png')}
          style={styles.heroImg}
          resizeMode="contain"
        />
      </View>

      {/* Main Form Card */}
      <View style={styles.card}>
        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Ionicons name="person" size={16} color={colors.bluePrimary} />
            <Text style={styles.label}>
              Full Name <Text style={styles.req}>*</Text>
            </Text>
          </View>
          <TextInput
            style={styles.input}
            value={fullName}
            onChangeText={setFullName}
            placeholder="Enter your full name"
            placeholderTextColor={colors.textPlaceholder}
          />
        </View>

        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Ionicons name="phone-portrait-outline" size={16} color={colors.bluePrimary} />
            <Text style={styles.label}>
              Mobile Number <Text style={styles.req}>*</Text>
            </Text>
          </View>
          <PhoneInput value={phone} onChangeText={setPhone} />
        </View>

        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Ionicons name="mail" size={16} color={colors.bluePrimary} />
            <Text style={styles.label}>
              Email Address <Text style={styles.req}>*</Text>
            </Text>
          </View>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="Enter your email address"
            placeholderTextColor={colors.textPlaceholder}
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </View>

        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Ionicons name="lock-closed" size={16} color={colors.bluePrimary} />
            <Text style={styles.label}>
              Password <Text style={styles.req}>*</Text>
            </Text>
          </View>
          <View style={styles.passBox}>
            <TextInput
              style={styles.passInput}
              value={password}
              onChangeText={setPassword}
              placeholder="Create a password"
              placeholderTextColor={colors.textPlaceholder}
              secureTextEntry={!showPass}
              autoCapitalize="none"
            />
            <TouchableOpacity onPress={() => setShowPass((v) => !v)}>
              <Ionicons name={showPass ? 'eye-outline' : 'eye-off-outline'} size={19} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <View style={styles.hintRow}>
            <Text style={styles.hintText}>Password must be at least 8 characters long</Text>
            <Ionicons name="information-circle-outline" size={14} color={colors.bluePrimary} style={{ marginLeft: 4 }} />
          </View>
        </View>

        <View style={styles.field}>
          <View style={styles.labelRow}>
            <Ionicons name="lock-closed" size={16} color={colors.bluePrimary} />
            <Text style={styles.label}>
              Confirm Password <Text style={styles.req}>*</Text>
            </Text>
          </View>
          <View style={styles.passBox}>
            <TextInput
              style={styles.passInput}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Confirm your password"
              placeholderTextColor={colors.textPlaceholder}
              secureTextEntry={!showConfirm}
              autoCapitalize="none"
            />
            <TouchableOpacity onPress={() => setShowConfirm((v) => !v)}>
              <Ionicons name={showConfirm ? 'eye-outline' : 'eye-off-outline'} size={19} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* T&C Checkbox */}
        <TouchableOpacity
          style={styles.checkRow}
          activeOpacity={0.8}
          onPress={() => setAccepted((v) => !v)}
        >
          <View style={[styles.checkbox, accepted && styles.checkboxChecked]}>
            {accepted && <Ionicons name="checkmark" size={14} color={colors.white} />}
          </View>
          <Text style={styles.checkText}>
            I agree to the <Text style={styles.link}>Terms &amp; Conditions</Text> and{' '}
            <Text style={styles.link}>Privacy Policy</Text>
          </Text>
        </TouchableOpacity>

        <GradientButton
          title="Register"
          onPress={handleRegister}
          loading={loading}
          rightIcon={<Ionicons name="arrow-forward" size={20} color={colors.white} />}
        />
      </View>

      {/* Bottom Login Link */}
      <View style={styles.footerRow}>
        <View style={styles.line} />
        <Text style={styles.footerText}>Already have an account? </Text>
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
    marginTop: 4,
    marginBottom: 12,
  },
  titleNavy: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.navy,
    lineHeight: 32,
  },
  titleTeal: {
    fontSize: 30,
    fontWeight: '800',
    color: colors.tealPrimary,
    lineHeight: 34,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textSecondary,
    marginTop: 6,
    lineHeight: 18,
  },
  heroImg: {
    width: 126,
    height: 110,
    marginLeft: 6,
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
  req: {
    color: colors.danger,
  },
  input: {
    backgroundColor: colors.white,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radii.md,
    height: 46,
    paddingHorizontal: 13,
    fontSize: 14,
    color: colors.navy,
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
  passInput: {
    flex: 1,
    fontSize: 14,
    color: colors.navy,
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  hintText: {
    fontSize: 11,
    color: colors.textSecondary,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 10,
    gap: 9,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.bluePrimary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  checkboxChecked: {
    backgroundColor: colors.bluePrimary,
  },
  checkText: {
    flex: 1,
    fontSize: 12.5,
    color: colors.textSecondary,
  },
  link: {
    color: colors.bluePrimary,
    fontWeight: '700',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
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
    marginTop: 10,
  },
  secureText: {
    fontSize: 12.5,
    color: colors.textSecondary,
    fontWeight: '500',
  },
});
