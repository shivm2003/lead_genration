import React, { useState, useEffect } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  StatusBar,
  Dimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Defs, LinearGradient as SvgGrad, Stop, Circle } from 'react-native-svg';
import { colors } from '../theme/colors';

const { width: SCREEN_W } = Dimensions.get('window');

export function BottomWave() {
  const insets = useSafeAreaInsets();
  const extra = Math.max(insets.bottom, 0);

  return (
    <View style={[styles.waveWrap, { height: 54 + extra }]} pointerEvents="none">
      <Svg width={SCREEN_W} height={54 + extra} viewBox="0 0 390 58" preserveAspectRatio="none">
        <Defs>
          <SvgGrad id="waveTeal" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#00E0A4" />
            <Stop offset="0.52" stopColor="#00A9C7" />
            <Stop offset="1" stopColor="#0068E3" />
          </SvgGrad>
          <SvgGrad id="waveBlue" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#0082EC" />
            <Stop offset="0.52" stopColor="#0052CC" />
            <Stop offset="1" stopColor="#00B9AA" />
          </SvgGrad>
        </Defs>
        <Path
          d="M0,18 C92,2 154,42 262,25 C320,16 355,6 390,14 L390,58 L0,58 Z"
          fill="url(#waveTeal)"
        />
        <Path
          d="M0,36 C115,16 205,52 390,20 L390,58 L0,58 Z"
          fill="url(#waveBlue)"
          opacity="0.94"
        />
      </Svg>
    </View>
  );
}

export function TopSkyBackdrop() {
  return (
    <View style={styles.topBg} pointerEvents="none">
      <Svg width={SCREEN_W} height={260} viewBox="0 0 390 260" preserveAspectRatio="none">
        <Defs>
          <SvgGrad id="skyGrad" x1="0" y1="0" x2="0.8" y2="1">
            <Stop offset="0" stopColor="#F8FBFF" />
            <Stop offset="0.55" stopColor="#EDF5FF" />
            <Stop offset="1" stopColor="#E1F0FF" stopOpacity="0.4" />
          </SvgGrad>
        </Defs>
        <Path d="M0,0 L390,0 L390,175 Q275,248 145,190 Q45,148 0,200 Z" fill="url(#skyGrad)" />
        <Circle cx="360" cy="36" r="122" fill="#D5EAFF" opacity="0.45" />
        <Circle cx="30" cy="14" r="88" fill="#DCF6F3" opacity="0.5" />
        {/* Delicate swoosh ribbon matching mockup tops */}
        <Path d="M180,8 Q285,35 390,95" stroke="#CCE5FF" strokeWidth="18" fill="none" opacity="0.35" />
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
  const insets = useSafeAreaInsets();
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(showEvt, (e) => setKeyboardHeight(e.endCoordinates?.height || 0));
    const s2 = Keyboard.addListener(hideEvt, () => setKeyboardHeight(0));
    return () => { s1.remove(); s2.remove(); };
  }, []);

  const bottomPad = (showWave && !hasTabBar ? 74 + insets.bottom : 24) + (keyboardHeight > 0 ? keyboardHeight + 24 : 0);

  return (
    <SafeAreaView style={[styles.safe, style]} edges={hasTabBar ? ['top'] : ['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.skyBg} />
      <TopSkyBackdrop />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: bottomPad },
              contentStyle,
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            automaticallyAdjustKeyboardInsets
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
    paddingHorizontal: 15,
  },
  waveWrap: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
});
