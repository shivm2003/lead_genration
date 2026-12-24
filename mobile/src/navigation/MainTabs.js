import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import CustomTabBar from '../components/CustomTabBar';
import HomeScreen from '../screens/home/HomeScreen';
import EmiCalculatorScreen from '../screens/calculator/EmiCalculatorScreen';
import MyApplicationsScreen from '../screens/dashboard/MyApplicationsScreen';
import OffersScreen from '../screens/offers/OffersScreen';
import ReferEarnScreen from '../screens/referral/ReferEarnScreen';

const Tab = createBottomTabNavigator();

export default function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="HomeTab" component={HomeScreen} />
      <Tab.Screen name="CalculatorTab" component={EmiCalculatorScreen} />
      <Tab.Screen name="ApplicationsTab" component={MyApplicationsScreen} />
      <Tab.Screen name="OffersTab" component={OffersScreen} />
      <Tab.Screen name="ReferralTab" component={ReferEarnScreen} />
    </Tab.Navigator>
  );
}

