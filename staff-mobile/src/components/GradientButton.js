import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients } from '../theme/colors';
import { radii, shadows } from '../theme/spacing';

export default function GradientButton({
  title,
  onPress,
  leftIcon,
  rightIcon,
  loading = false,
  disabled = false,
  style,
  height = 52,
  colorsOverride,
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      style={[styles.wrap, (disabled || loading) && styles.disabled, style]}
    >
      <LinearGradient
        colors={colorsOverride || gradients.primaryCta}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={[styles.btn, { height }]}
      >
        {loading ? (
          <ActivityIndicator color={colors.white} />
        ) : (
          <View style={styles.inner}>
            {leftIcon && <View style={styles.iconLeft}>{leftIcon}</View>}
            <Text style={styles.text}>{title}</Text>
            {rightIcon && <View style={styles.iconRight}>{rightIcon}</View>}
          </View>
        )}
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radii.md,
    ...shadows.button,
  },
  btn: {
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLeft: {
    marginRight: 9,
  },
  iconRight: {
    marginLeft: 9,
  },
  text: {
    color: colors.white,
    fontSize: 16.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  disabled: {
    opacity: 0.65,
  },
});

