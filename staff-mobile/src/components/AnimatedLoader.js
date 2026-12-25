import React, { useEffect, useRef } from 'react';
import { View, Text, Image, Animated, Easing, Modal, StyleSheet } from 'react-native';
import { colors } from '../theme/colors';
import { radii } from '../theme/spacing';

export function AnimatedLoader({ text = 'Loading…', subtext = 'Loan Solutions • Your Dream • Our Support', fullScreen = false }) {
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const dot1 = useRef(new Animated.Value(0.3)).current;
  const dot2 = useRef(new Animated.Value(0.3)).current;
  const dot3 = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1200,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    const dotLoop = Animated.loop(
      Animated.stagger(180, [
        Animated.sequence([
          Animated.timing(dot1, { toValue: 1, duration: 360, useNativeDriver: true }),
          Animated.timing(dot1, { toValue: 0.25, duration: 360, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(dot2, { toValue: 1, duration: 360, useNativeDriver: true }),
          Animated.timing(dot2, { toValue: 0.25, duration: 360, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(dot3, { toValue: 1, duration: 360, useNativeDriver: true }),
          Animated.timing(dot3, { toValue: 0.25, duration: 360, useNativeDriver: true }),
        ]),
      ])
    );

    spinLoop.start();
    pulseLoop.start();
    dotLoop.start();
    return () => {
      spinLoop.stop();
      pulseLoop.stop();
      dotLoop.stop();
    };
  }, [spin, pulse, dot1, dot2, dot3]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const auraScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.18] });
  const auraOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0.12] });

  return (
    <View style={[styles.container, fullScreen && styles.fullScreen]}>
      <View style={styles.orbitWrap}>
        <Animated.View style={[styles.auraRing, { transform: [{ scale: auraScale }], opacity: auraOpacity }]} />
        <Animated.View style={[styles.spinRing, { transform: [{ rotate }] }]} />
        <View style={styles.logoCard}>
          <Image source={require('../../assets/logo-mark.png')} style={styles.logo} resizeMode="contain" />
        </View>
      </View>

      <Text style={styles.title}>{text}</Text>
      {subtext ? <Text style={styles.sub}>{subtext}</Text> : null}

      <View style={styles.dotsRow}>
        {[dot1, dot2, dot3].map((d, i) => (
          <Animated.View key={i} style={[styles.dot, { opacity: d }]} />
        ))}
      </View>
    </View>
  );
}

export function LoadingOverlay({ visible = false, text = 'Processing…', subtext = 'Syncing with Loan Solutions' }) {
  if (!visible) return null;
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.overlayCard}>
          <AnimatedLoader text={text} subtext={subtext} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center', paddingVertical: 32, paddingHorizontal: 20 },
  fullScreen: { flex: 1, backgroundColor: colors.skyBg },
  orbitWrap: { width: 88, height: 88, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  auraRing: {
    position: 'absolute',
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#BFDBFE',
  },
  spinRing: {
    position: 'absolute',
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 3.5,
    borderColor: '#DBEAFE',
    borderTopColor: colors.bluePrimary,
    borderRightColor: colors.bluePrimary,
  },
  logoCard: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    shadowColor: '#0A66FF',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 4,
  },
  logo: { width: 38, height: 38 },
  title: { fontSize: 15, fontWeight: '800', color: colors.navy, textAlign: 'center' },
  sub: { fontSize: 11, fontWeight: '600', color: colors.textSecondary, marginTop: 3, textAlign: 'center' },
  dotsRow: { flexDirection: 'row', gap: 6, marginTop: 10 },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.bluePrimary },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 34, 83, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  overlayCard: {
    width: '100%',
    maxWidth: 300,
    backgroundColor: colors.white,
    borderRadius: radii.xl || 20,
    paddingVertical: 10,
    paddingHorizontal: 14,
    shadowColor: '#0B2253',
    shadowOpacity: 0.2,
    shadowRadius: 18,
    elevation: 10,
  },
});

