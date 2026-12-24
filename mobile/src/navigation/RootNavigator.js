import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../services/authContext';
import AuthStack from './AuthStack';
import MainTabs from './MainTabs';
import EligibilityCalculatorScreen from '../screens/calculator/EligibilityCalculatorScreen';
import ApplyLoanScreen from '../screens/application/ApplyLoanScreen';
import ApplicationDetailsScreen from '../screens/application/ApplicationDetailsScreen';
import EnquiryTrackingScreen from '../screens/application/EnquiryTrackingScreen';
import ReferEarnScreen from '../screens/referral/ReferEarnScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';
import AdminCallingScreen from '../screens/admin/AdminCallingScreen';
import HelpSupportScreen from '../screens/support/HelpSupportScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import { colors } from '../theme/colors';

const Stack = createNativeStackNavigator();

export default function RootNavigator() {
  const { isAuthenticated, hydrated } = useAuth();

  if (!hydrated) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.skyBg }}>
        <ActivityIndicator size="large" color={colors.bluePrimary} />
      </View>
    );
  }

  return (
    <NavigationContainer>
      {isAuthenticated ? (
        <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
          <Stack.Screen name="MainTabs" component={MainTabs} />
          <Stack.Screen name="EligibilityCalculator" component={EligibilityCalculatorScreen} />
          <Stack.Screen name="ApplyLoan" component={ApplyLoanScreen} />
          <Stack.Screen name="ApplicationDetails" component={ApplicationDetailsScreen} />
          <Stack.Screen name="EnquiryTracking" component={EnquiryTrackingScreen} />
          <Stack.Screen name="ReferEarn" component={ReferEarnScreen} />
          <Stack.Screen name="Profile" component={ProfileScreen} />
          <Stack.Screen name="AdminCalling" component={AdminCallingScreen} />
          <Stack.Screen name="HelpSupport" component={HelpSupportScreen} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        </Stack.Navigator>
      ) : (
        <AuthStack />
      )}
    </NavigationContainer>
  );
}

