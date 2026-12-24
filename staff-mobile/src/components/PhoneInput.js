import React from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { radii } from '../theme/spacing';

export function IndiaFlagMini() {
  return (
    <View style={styles.flag}>
      <View style={[styles.stripe, { backgroundColor: '#FF9933' }]} />
      <View style={[styles.stripe, { backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }]}>
        <View style={styles.chakra} />
      </View>
      <View style={[styles.stripe, { backgroundColor: '#138808' }]} />
    </View>
  );
}

export default function PhoneInput({
  value,
  onChangeText,
  placeholder = 'Enter your mobile number',
  style,
  compact = false,
}) {
  return (
    <View style={[styles.box, compact && styles.boxCompact, style]}>
      <View style={styles.prefix}>
        <IndiaFlagMini />
        {!compact && (
          <Ionicons name="chevron-down" size={14} color={colors.textSecondary} style={{ marginLeft: 4 }} />
        )}
        <Text style={styles.code}>+91</Text>
      </View>
      <View style={styles.divider} />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={(t) => onChangeText(t.replace(/[^\d]/g, '').slice(0, 10))}
        placeholder={placeholder}
        placeholderTextColor={colors.textPlaceholder}
        keyboardType="phone-pad"
        maxLength={10}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radii.md,
    height: 48,
    paddingHorizontal: 12,
  },
  boxCompact: {
    height: 44,
    paddingHorizontal: 8,
  },
  prefix: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flag: {
    width: 22,
    height: 15,
    borderRadius: 2,
    overflow: 'hidden',
    borderWidth: 0.4,
    borderColor: '#CBD5E1',
  },
  stripe: {
    flex: 1,
  },
  chakra: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    borderWidth: 0.7,
    borderColor: '#000080',
  },
  code: {
    marginLeft: 5,
    fontSize: 14,
    fontWeight: '700',
    color: colors.navy,
  },
  divider: {
    width: 1,
    height: 22,
    backgroundColor: colors.divider,
    marginHorizontal: 10,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: colors.navy,
    paddingVertical: 0,
  },
});

