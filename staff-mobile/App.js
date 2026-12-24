import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StaffAuthProvider, useStaffAuth } from './src/services/staffAuthContext';
import { ToastProvider } from './src/components/ToastProvider';
import StaffRootNavigator from './src/navigation/StaffRootNavigator';

function OfflineBanner() {
  const { isOffline, isAuthenticated } = useStaffAuth();
  const insets = useSafeAreaInsets();
  if (!isAuthenticated || !isOffline) return null;
  return (
    <View style={[styles.banner, { paddingTop: Math.max(insets.top, 6) }]}>
      <Ionicons name="cloud-offline" size={14} color="#FFFFFF" />
      <Text style={styles.txt}>Offline — reconnecting heartbeat automatically…</Text>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ToastProvider>
        <StaffAuthProvider>
          <OfflineBanner />
          <StaffRootNavigator />
        </StaffAuthProvider>
      </ToastProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#B45309',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingBottom: 5,
    paddingHorizontal: 12,
  },
  txt: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
});
