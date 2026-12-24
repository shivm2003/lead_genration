import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StaffAuthProvider } from './src/services/staffAuthContext';
import StaffRootNavigator from './src/navigation/StaffRootNavigator';

export default function App() {
  return (
    <SafeAreaProvider>
      <StaffAuthProvider>
        <StaffRootNavigator />
      </StaffAuthProvider>
    </SafeAreaProvider>
  );
}

