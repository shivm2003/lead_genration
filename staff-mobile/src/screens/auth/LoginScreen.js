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
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import ScreenShell from '../../components/ScreenShell';
import { BrandLogoRow } from '../../components/BrandHeader';
import PhoneInput from '../../components/PhoneInput';
import GradientButton from '../../components/GradientButton';
import TrustStrip from '../../components/TrustStrip';
import { useStaffAuth } from '../../services/staffAuthContext';
import { colors } from '../../theme/colors';
import { radii } from '../../theme/spacing';

const { width: SCREEN_W } = Dimensions.get('window');

export default function LoginScreen() {
  const { login } = useStaffAuth();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (phone.length !== 10) {
      Alert.alert('Mobile Number Required', 'Please enter your 10-digit registered staff mobile number.');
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
      Alert.alert('Login Failed', err.message || 'Unable to sign in. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenShell showWave={false} contentStyle={styles.scrollPad}>
      {/* Identical top-right corner promo arc from customer app */}
      <View style={styles.cornerArcWrap} pointerEvents="none">
        <Svg width={210} height={180} viewBox="0 0 210 180">
          <Circle cx="165" cy="18" r="145" fill="#DCEEFF" opacity="0.52" />
          <Circle cx="170" cy="12" r="112" fill="#E9F5FF" opacity="0.72" />
        </Svg>
        <View style={styles.promoTextWrap}>
          <Text style={styles.promoLine1}>Staff Portal</Text>
          <Text style={styles.promoLine2}>
            Admin &amp; <Text style={styles.promoTeal}>Super Admin</Text>
          </Text>
          <Svg width={120} height={8} viewBox="0 0 120 8" style={{ marginTop: 2 }}>
            <Path d="M4,6 Q58,1 116,4" stroke={colors.tealBright} strokeWidth="2.5" strokeLinecap="round" fill="none" />
          </Svg>
        </View>
      </View>

      {/* Identical Stacked Brand Logo */}
      <View style={styles.logoSection}>
        <BrandLogoRow stacked />
      </View>

      <View style={styles.headingWrap}>
        <Text style={styles.title}>Welcome Back</Text>
        <Text style={styles.subtitle}>Sign in with your staff account to continue</Text>
      </View>

      <View style={styles.fieldGroup}>
        <View style={styles.labelRow}>
          <Ionicons name="phone-portrait" size={17} color={colors.bluePrimary} />
          <Text style={styles.label}>Mobile Number</Text>
        </View>
        <PhoneInput value={phone} onChangeText={setPhone} />
      </View>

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
          <TouchableOpacity
            onPress={() => setShowPassword((v) => !v)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons
              name={showPassword ? 'eye-outline' : 'eye-off-outline'}
              size={20}
              color={colors.textSecondary}
            />
          </TouchableOpacity>
        </View>
      </View>

      <GradientButton
        title="Login"
        onPress={handleLogin}
        loading={loading}
        leftIcon={<MaterialCommunityIcons name="login-variant" size={22} color={colors.white} />}
        style={{ marginTop: 10 }}
      />

      <View style={styles.staffNote}>
        <Ionicons name="shield-checkmark" size={15} color={colors.bluePrimary} />
        <Text style={styles.staffNoteText}>
          Role-based access • Accounts managed by Super Admin
        </Text>
      </View>

      <TrustStrip style={{ marginTop: 10 }} />

      {/* Identical bottom skyline + rising arrow + couple + layered wave */}
      <View style={styles.bottomArtWrap} pointerEvents="none">
        <Svg width={SCREEN_W} height={154} viewBox="0 0 390 154" preserveAspectRatio="none">
          <Rect x="165" y="60" width="24" height="68" fill="#DCECF9" rx="2" />
          <Rect x="195" y="42" width="32" height="86" fill="#CEE4F7" rx="2" />
          <Rect x="234" y="64" width="28" height="64" fill="#DCECF9" rx="2" />
          <Rect x="268" y="44" width="38" height="84" fill="#C9E1F6" rx="2" />
          <Rect x="314" y="68" width="26" height="60" fill="#DCECF9" rx="2" />
          <Rect x="346" y="54" width="30" height="74" fill="#D5E9FA" rx="2" />
          <Path d="M238,108 Q298,86 350,36" stroke="#8BCFF8" strokeWidth="8" strokeLinecap="round" fill="none" />
          <Path d="M337,32 L357,26 L352,47 Z" fill="#8BCFF8" />
          <Path d="M0,104 C82,82 150,128 258,106 C322,94 360,76 390,82 L390,154 L0,154 Z" fill="#00D2A7" />
          <Path d="M0,120 C115,92 210,142 390,96 L390,154 L0,154 Z" fill="#005AD6" />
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
  scrollPad: { paddingHorizontal: 20, paddingBottom: 0 },
  cornerArcWrap: { position: 'absolute', top: -10, right: -14, width: 210, height: 180, alignItems: 'center', justifyContent: 'center', zIndex: 0 },
  promoTextWrap: { position: 'absolute', top: 48, right: 22, alignItems: 'center', transform: [{ rotate: '-8deg' }] },
  promoLine1: { fontSize: 13.5, fontWeight: '700', color: colors.navy },
  promoLine2: { fontSize: 13, fontWeight: '800', color: colors.navy, marginTop: 1 },
  promoTeal: { color: colors.tealPrimary },
  logoSection: { alignItems: 'flex-start', marginTop: 10, marginLeft: 12, zIndex: 2 },
  headingWrap: { marginTop: 18, marginBottom: 16 },
  title: { fontSize: 32, fontWeight: '800', color: colors.navy, letterSpacing: -0.5 },
  subtitle: { fontSize: 14.5, fontWeight: '500', color: colors.textSecondary, marginTop: 3 },
  fieldGroup: { marginBottom: 14 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 6 },
  label: { fontSize: 14.5, fontWeight: '700', color: colors.navy },
  inputBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, borderWidth: 1.2, borderColor: colors.border, borderRadius: radii.md, height: 48, paddingHorizontal: 14 },
  input: { flex: 1, fontSize: 14, color: colors.navy },
  staffNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16, paddingVertical: 9, borderRadius: radii.pill, backgroundColor: colors.blueTint },
  staffNoteText: { fontSize: 11.5, fontWeight: '700', color: colors.navy },
  bottomArtWrap: { marginHorizontal: -20, marginTop: 'auto', paddingTop: 16, position: 'relative' },
  coupleImg: { position: 'absolute', left: 2, bottom: 0, width: 178, height: 146 },
});

