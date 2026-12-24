import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path, Defs, LinearGradient as SvgGrad, Stop } from 'react-native-svg';
import { colors } from '../theme/colors';
import { shadows } from '../theme/spacing';

function CurvedSwoosh({ width = 136, height = 9 }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 140 10" style={{ marginTop: 2 }}>
      <Defs>
        <SvgGrad id="lsArc" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#00C9A7" />
          <Stop offset="0.55" stopColor="#008AD8" />
          <Stop offset="1" stopColor="#0057D9" stopOpacity="0.15" />
        </SvgGrad>
      </Defs>
      <Path d="M2,7 Q58,0 138,4" stroke="url(#lsArc)" strokeWidth="2.8" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

/**
 * stacked: Login screen exact layout (icon mark ABOVE "Loan Solutions" + italic tagline + curved teal swoosh)
 * inline: Inner screens & Home exact layout (icon mark LEFT of "Loan Solutions" + tagline + curved swoosh)
 */
export function BrandLogoRow({ stacked = false, compact = false, centered = false }) {
  if (stacked) {
    return (
      <View style={styles.stackedWrap}>
        <Image
          source={require('../../assets/logo-mark.png')}
          style={styles.stackedMark}
          resizeMode="contain"
        />
        <Text style={styles.stackedTitle}>Loan Solutions</Text>
        <Text style={styles.stackedTagline}>Your Dream • Our Support</Text>
        <CurvedSwoosh width={142} height={10} />
      </View>
    );
  }

  return (
    <View style={[styles.inlineRow, centered && { justifyContent: 'center' }]}>
      <Image
        source={require('../../assets/logo-mark.png')}
        style={[styles.inlineMark, compact && styles.inlineMarkCompact]}
        resizeMode="contain"
      />
      <View style={styles.inlineTextCol}>
        <Text style={[styles.inlineTitle, compact && styles.inlineTitleCompact]}>
          Loan Solutions
        </Text>
        <Text style={[styles.inlineTagline, compact && styles.inlineTaglineCompact]}>
          Your Dream • Our Support
        </Text>
        <CurvedSwoosh width={compact ? 112 : 124} height={7} />
      </View>
    </View>
  );
}

export default function BrandHeader({
  showBack = false,
  onBack,
  showHome = false,
  onHome,
  rightSlot = null,
}) {
  return (
    <View style={styles.header}>
      <View style={styles.sideSlot}>
        {showBack && (
          <TouchableOpacity style={styles.circleBtn} onPress={onBack} activeOpacity={0.75}>
            <Ionicons name="arrow-back" size={20} color={colors.navy} />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.centerSlot}>
        <BrandLogoRow compact centered />
      </View>

      <View style={[styles.sideSlot, styles.rightAlign]}>
        {rightSlot ? (
          rightSlot
        ) : showHome ? (
          <TouchableOpacity style={styles.circleBtn} onPress={onHome} activeOpacity={0.75}>
            <Ionicons name="home" size={18} color={colors.navy} />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingBottom: 6,
  },
  sideSlot: { width: 42, alignItems: 'flex-start' },
  rightAlign: { alignItems: 'flex-end' },
  centerSlot: { flex: 1, alignItems: 'center' },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.soft,
  },
  stackedWrap: {
    alignItems: 'center',
  },
  stackedMark: {
    width: 96,
    height: 76,
    marginBottom: 2,
  },
  stackedTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: colors.navy,
    letterSpacing: -0.4,
  },
  stackedTagline: {
    fontSize: 10.5,
    fontStyle: 'italic',
    fontWeight: '600',
    color: colors.navy,
    marginTop: 1,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlineMark: {
    width: 56,
    height: 44,
  },
  inlineMarkCompact: {
    width: 48,
    height: 38,
  },
  inlineTextCol: {
    alignItems: 'flex-start',
  },
  inlineTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: colors.navy,
    letterSpacing: -0.3,
    lineHeight: 21,
  },
  inlineTitleCompact: {
    fontSize: 17.5,
    lineHeight: 19,
  },
  inlineTagline: {
    fontSize: 9.8,
    fontStyle: 'italic',
    fontWeight: '600',
    color: colors.navy,
  },
  inlineTaglineCompact: {
    fontSize: 9.2,
  },
});
