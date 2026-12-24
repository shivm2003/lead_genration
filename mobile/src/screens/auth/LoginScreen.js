import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
  Alert,
  Dimensions,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path, Rect } from 'react-native-svg';
import ScreenShell from '../../components/ScreenShell';
import { BrandLogoRow } from '../../components/BrandHeader';
import PhoneInput from '../../components/PhoneInput';
import GradientButton from '../../components/GradientButton';
import OutlineButton from '../../components/OutlineButton';
import TrustStrip from '../../components/TrustStrip';
import { useAuth } from '../../services/authContext';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const { width: SCREEN_W } = Dimensions.get('window');

export default function LoginScreen({ navigation }) {
  const { login } = useAuth();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (phone.length !== 10) {
      Alert.alert('Mobile Number Required', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!password) {
      Alert.alert('Password Required', 'Please enter your password.');
      return;
    }
    setLoading(true);
    try {
      await login({ phone, password });
    } catch (err) {
      Alert.alert('Login Failed', err.message || 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenShell showWave={false} contentStyle={styles.scrollPad}>
      {/* Top logo + "Apply for a Loan in Just a Few Clicks" corner bubble */}
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <BrandLogoRow />
        </View>
        <View style={styles.promoBubble}>
          <Text style={styles.promoLine1}>Apply for a Loan</Text>
          <Text style={styles.promoLine2}>
            in Just a <Text style={styles.promoTeal}>Few Clicks</Text>
          </Text>
          <View style={styles.promoUnderline} />
        </View>
      </View>

      {/* Welcome Heading */}
      <View style={styles.headingWrap}>
        <Text style={styles.title}>Welcome Back</Text>
        <Text style={styles.subtitle}>Sign in to continue your loan journey</Text>
      </View>

      {/* Mobile Number Field */}
      <View style={styles.fieldGroup}>
        <View style={styles.labelRow}>
          <Ionicons name="phone-portrait-outline" size={17} color={colors.bluePrimary} />
          <Text style={styles.label}>Mobile Number</Text>
        </View>
        <PhoneInput value={phone} onChangeText={setPhone} />
      </View>

      {/* Password Field */}
      <View style={styles.fieldGroup}>
        <View style={styles.labelRow}>
          <Ionicons name="lock-closed" size={17} color={colors.bluePrimary} />
          <Text style={styles.label}>Password</Text>
        </View>
        <View style={styles.inputBox}>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            placeholder="Enter your password"
            placeholderTextColor={colors.textPlaceholder}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
          />
          <TouchableOpacity onPress={() => setShowPassword((v) => !v)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons
              name={showPassword ? 'eye-outline' : 'eye-off-outline'}
              size={20}
              color={colors.textSecondary}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Forgot Password */}
      <TouchableOpacity
        style={styles.forgotWrap}
        onPress={() => navigation.navigate('ForgotPassword')}
      >
        <Text style={styles.forgotText}>Forgot password?</Text>
      </TouchableOpacity>

      {/* Login CTA */}
      <GradientButton
        title="Login"
        onPress={handleLogin}
        loading={loading}
        leftIcon={<MaterialCommunityIcons name="login-variant" size={22} color={colors.white} />}
        style={{ marginTop: 6 }}
      />

      {/* Divider */}
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>New to Loan Solutions?</Text>
        <View style={styles.dividerLine} />
      </View>

      {/* Create an Account Button */}
      <View style={styles.createWrap}>
        <OutlineButton
          title="Create an Account"
          onPress={() => navigation.navigate('Register')}
          leftIcon={<Ionicons name="person-add" size={18} color={colors.bluePrimary} />}
          style={{ width: '82%' }}
          height={46}
        />
      </View>

      {/* Trust Strip */}
      <TrustStrip style={{ marginTop: 14 }} />

      {/* Bottom Skyline + Wave Artwork matching Login Page.png */}
      <View style={styles.bottomArtWrap} pointerEvents="none">
        <Svg width={SCREEN_W} height={116} viewBox="0 0 390 116" preserveAspectRatio="none">
          {/* Subtle cityscape silhouettes */}
          <Rect x="175" y="42" width="26" height="60" fill="#DCECF9" rx="2" />
          <Rect x="206" y="28" width="32" height="74" fill="#CEE4F7" rx="2" />
          <Rect x="245" y="48" width="28" height="54" fill="#DCECF9" rx="2" />
          <Rect x="278" y="34" width="36" height="68" fill="#C9E1F6" rx="2" />
          <Rect x="320" y="54" width="24" height="48" fill="#DCECF9" rx="2" />
          {/* Rising arrow accent */}
          <Path
            d="M235,88 Q290,72 342,30"
            stroke="#8FD1F8"
            strokeWidth="7"
            strokeLinecap="round"
            fill="none"
          />
          <Path d="M331,26 L349,22 L344,40 Z" fill="#8FD1F8" />
          {/* Teal & Blue layered wave */}
          <Path
            d="M0,74 C80,58 145,98 255,80 C320,69 360,52 390,58 L390,116 L0,116 Z"
            fill="#00CFA5"
          />
          <Path
            d="M0,88 C115,64 210,108 390,70 L390,116 L0,116 Z"
            fill="#005AD6"
          />
        </Svg>
        <Image
          source={require('../../../assets/illustrations/login-couple.png')}
          style={styles.coupleImg}
          resizeMode="contain"
        />
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  scrollPad: {
    paddingHorizontal: 20,
    paddingBottom: 0,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  promoBubble: {
    backgroundColor: '#E5F2FD',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginLeft: 8,
  },
  promoLine1: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.navy,
  },
  promoLine2: {
    fontSize: 12.5,
    fontWeight: '800',
    color: colors.navy,
    marginTop: 1,
  },
  promoTeal: {
    color: colors.tealPrimary,
  },
  promoUnderline: {
    width: 68,
    height: 2,
    borderRadius: 2,
    backgroundColor: colors.tealBright,
    marginTop: 3,
  },
  headingWrap: {
    marginTop: 22,
    marginBottom: 18,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: colors.navy,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14.5,
    fontWeight: '500',
    color: colors.textSecondary,
    marginTop: 4,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 7,
  },
  label: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.navy,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radii.md,
    height: 48,
    paddingHorizontal: 14,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: colors.navy,
  },
  forgotWrap: {
    alignSelf: 'flex-end',
    marginBottom: 10,
  },
  forgotText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: colors.bluePrimary,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.divider,
  },
  dividerText: {
    marginHorizontal: 10,
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  createWrap: {
    alignItems: 'center',
  },
  bottomArtWrap: {
    marginHorizontal: -20,
    marginTop: 'auto',
    paddingTop: 18,
    position: 'relative',
  },
  coupleImg: {
    position: 'absolute',
    left: 6,
    bottom: 8,
    width: 148,
    height: 112,
  },
});
