import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { radii } from '../theme/spacing';

export default function InfoBanner({ text, title, tone = 'blue', style }) {
  const bg = tone === 'green' ? colors.greenTint : colors.blueTint;
  const border = tone === 'green' ? '#BCEBD4' : colors.border;
  const iconColor = tone === 'green' ? colors.greenWhatsApp : colors.bluePrimary;

  return (
    <View style={[styles.box, { backgroundColor: bg, borderColor: border }, style]}>
      <Ionicons name="information-circle" size={20} color={iconColor} style={{ marginRight: 9 }} />
      <View style={{ flex: 1 }}>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        <Text style={styles.text}>{text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  title: {
    fontSize: 13.5,
    fontWeight: '800',
    color: colors.navy,
    marginBottom: 2,
  },
  text: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textSecondary,
    lineHeight: 16.5,
  },
});

