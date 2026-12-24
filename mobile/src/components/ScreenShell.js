import React from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Defs, LinearGradient as SvgGrad, Stop, Circle } from 'react-native-svg';
import { colors } from '../theme/colors';

const { width: SCREEN_W } = Dimensions.get('window');

export function BottomWave() {
  return (
    <View style={styles.waveWrap} pointerEvents="none">
      <Svg width={SCREEN_W} height={58} viewBox="0 0 390 58" preserveAspectRatio="none">
        <Defs>
          <SvgGrad id="waveTeal" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#00E0A4" />
            <Stop offset="0.55" stopColor="#00A8C6" />
            <Stop offset="1" stopColor="#0066E0" />
          </SvgGrad>
          <SvgGrad id="waveBlue" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#007CE8" />
            <Stop offset="0.5" stopColor="#0052CC" />
            <Stop offset="1" stopColor="#00B8A9" />
          </SvgGrad>
        </Defs>
        <Path
          d="M0,18 C90,2 150,40 260,26 C320,18 355,8 390,14 L390,58 L0,58 Z"
          fill="url(#waveTeal)"
        />
        <Path
          d="M0,36 C110,16 200,52 390,20 L390,58 L0,58 Z"
          fill="url(#waveBlue)"
          opacity="0.92"
        />
      </Svg>
    </View>
  );
}

export function TopSkyBackdrop() {
  return (
    <View style={styles.topBg} pointerEvents="none">
      <Svg width={SCREEN_W} height={240} viewBox="0 0 390 240" preserveAspectRatio="none">
        <Defs>
          <SvgGrad id="skySoft" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#F5FAFF" />
            <Stop offset="1" stopColor="#E6F3FF" />
          </SvgGrad>
        </Defs>
        <Path d="M0,0 L390,0 L390,175 Q275,245 140,185 Q45,142 0,195 Z" fill="url(#skySoft)" />
        <Circle cx="345" cy="40" r="105" fill="#DCEEFF" opacity="0.55" />
        <Circle cx="40" cy="18" r="78" fill="#E1F7F4" opacity="0.55" />
      </Svg>
    </View>
  );
}

export default function ScreenShell({
  children,
  scroll = true,
  showWave = true,
  hasTabBar = false,
  contentStyle,
  style,
}) {
  return (
    <SafeAreaView style={[styles.safe, style]} edges={hasTabBar ? ['top'] : ['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.skyBg} />
      <TopSkyBackdrop />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[
              styles.scrollContent,
              showWave && !hasTabBar ? { paddingBottom: 72 } : { paddingBottom: 24 },
              contentStyle,
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.flex, contentStyle]}>{children}</View>
        )}
      </KeyboardAvoidingView>
      {showWave && !hasTabBar && <BottomWave />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F4F9FF',
  },
  flex: {
    flex: 1,
  },
  topBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
  },
  waveWrap: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
});
