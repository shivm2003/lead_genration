import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme/colors';
import { shadows } from '../theme/spacing';

const TAB_CONFIG = {
  HomeTab: { label: 'Home', icon: 'home' },
  CalculatorTab: { label: 'Calculator', icon: 'calculator' },
  ApplicationsTab: { label: 'My Applications', icon: 'document-text' },
  OffersTab: { label: 'Offers', icon: 'gift' },
  ReferralTab: { label: 'Referral', icon: 'people' },
};

export default function CustomTabBar({ state, navigation }) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {state.routes.map((route, index) => {
        const isFocused = state.index === index;
        const cfg = TAB_CONFIG[route.name] || { label: route.name, icon: 'ellipse' };

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        return (
          <TouchableOpacity
            key={route.key}
            style={[styles.tab, route.name === 'ApplicationsTab' && { flex: 1.32 }]}
            onPress={onPress}
            activeOpacity={0.75}
          >
            <Ionicons
              name={cfg.icon}
              size={22}
              color={isFocused ? colors.bluePrimary : '#64748B'}
            />
            <Text
              style={[styles.label, isFocused && styles.labelActive]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {cfg.label}
            </Text>
            {isFocused && <View style={styles.activeBar} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: 8,
    paddingHorizontal: 2,
    ...shadows.tabBar,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  label: {
    fontSize: 9.8,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
  labelActive: {
    color: colors.bluePrimary,
    fontWeight: '800',
  },
  activeBar: {
    marginTop: 2,
    width: 34,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.bluePrimary,
  },
});
