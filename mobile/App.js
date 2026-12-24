import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from './src/services/authContext';
import { ApplicationsProvider } from './src/services/applicationsContext';
import RootNavigator from './src/navigation/RootNavigator';

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ApplicationsProvider>
          <StatusBar style="dark" />
          <RootNavigator />
        </ApplicationsProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
