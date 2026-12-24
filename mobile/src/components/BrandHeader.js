import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { shadows } from '../theme/spacing';

export function BrandLogoRow({ compact = false, centered = false }) {
  return (
    <View style={[styles.logoWrap, centered && styles.logoCentered]}>
      <Image
        source={require('../../assets/logo.png')}
        style={[styles.logoImg, compact && styles.logoImgCompact]}
        resizeMode="contain"
      />
      <Text style={[styles.tagline, compact && styles.taglineCompact]}>
        Your Dream • Our Support
      </Text>
      <View style={styles.taglineBar} />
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
  sideSlot: {
    width: 44,
    alignItems: 'flex-start',
  },
  rightAlign: {
    alignItems: 'flex-end',
  },
  centerSlot: {
    flex: 1,
    alignItems: 'center',
  },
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
  logoWrap: {
    alignItems: 'flex-start',
  },
  logoCentered: {
    alignItems: 'center',
  },
  logoImg: {
    width: 190,
    height: 44,
  },
  logoImgCompact: {
    width: 168,
    height: 34,
  },
  tagline: {
    fontSize: 11,
    fontStyle: 'italic',
    fontWeight: '600',
    color: colors.navy,
    marginTop: 1,
  },
  taglineCompact: {
    fontSize: 9.5,
  },
  taglineBar: {
    width: 82,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: colors.tealBright,
    marginTop: 2,
  },
});
