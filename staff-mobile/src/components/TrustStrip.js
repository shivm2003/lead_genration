import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { radii } from '../theme/spacing';

export default function TrustStrip({ style, bg = 'transparent' }) {
  return (
    <View style={[styles.row, { backgroundColor: bg }, style]}>
      <View style={styles.item}>
        <View style={styles.iconCircle}>
          <Ionicons name="shield-checkmark" size={16} color={colors.tealPrimary} />
        </View>
        <Text style={styles.label}>{'100% Secure\n& Trusted'}</Text>
      </View>

      <View style={styles.divider} />

      <View style={styles.item}>
        <View style={styles.iconCircle}>
          <Ionicons name="flash" size={16} color={colors.tealPrimary} />
        </View>
        <Text style={styles.label}>{'Quick & Easy\nProcess'}</Text>
      </View>

      <View style={styles.divider} />

      <View style={styles.item}>
        <View style={styles.iconCircle}>
          <FontAwesome5 name="handshake" size={13} color={colors.tealPrimary} />
        </View>
        <Text style={styles.label}>{'Your Growth\nOur Priority'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: radii.md,
  },
  item: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  iconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.tealTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10.2,
    fontWeight: '700',
    color: colors.navy,
    lineHeight: 13,
  },
  divider: {
    width: 1,
    height: 24,
    backgroundColor: colors.divider,
    marginHorizontal: 3,
  },
});

