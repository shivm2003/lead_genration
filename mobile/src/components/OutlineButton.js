import React from 'react';
import { TouchableOpacity, Text, StyleSheet, View } from 'react-native';
import { colors } from '../theme/colors';
import { radii } from '../theme/spacing';

export default function OutlineButton({
  title,
  onPress,
  leftIcon,
  rightIcon,
  style,
  height = 46,
  textStyle,
  borderColor = colors.bluePrimary,
  textColor = colors.bluePrimary,
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.78}
      style={[styles.btn, { height, borderColor }, style]}
    >
      <View style={styles.inner}>
        {leftIcon && <View style={styles.iconLeft}>{leftIcon}</View>}
        <Text style={[styles.text, { color: textColor }, textStyle]}>{title}</Text>
        {rightIcon && <View style={styles.iconRight}>{rightIcon}</View>}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    borderRadius: radii.pill,
    borderWidth: 1.5,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLeft: { marginRight: 8 },
  iconRight: { marginLeft: 8 },
  text: {
    fontSize: 15,
    fontWeight: '700',
  },
});

