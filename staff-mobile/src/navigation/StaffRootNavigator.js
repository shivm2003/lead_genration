import React, { useRef } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { AnimatedLoader } from '../components/AnimatedLoader';
import { useStaffAuth } from '../services/staffAuthContext';
import { colors } from '../theme/colors';

import LoginScreen from '../screens/auth/LoginScreen';
import SADashboardScreen from '../screens/superadmin/SADashboardScreen';
import SALeadDatabaseScreen from '../screens/superadmin/SALeadDatabaseScreen';
import SABulkAssignScreen from '../screens/superadmin/SABulkAssignScreen';
import SAActivityMonitorScreen from '../screens/superadmin/SAActivityMonitorScreen';
import SAAdminsScreen from '../screens/superadmin/SAAdminsScreen';
import SAExcelImportScreen from '../screens/superadmin/SAExcelImportScreen';
import SAIndividualAssignScreen from '../screens/superadmin/SAIndividualAssignScreen';
import SAReassignScreen from '../screens/superadmin/SAReassignScreen';
import SACallAuditScreen from '../screens/superadmin/SACallAuditScreen';
import SADocumentsScreen from '../screens/superadmin/SADocumentsScreen';
import SAUsersDirectoryScreen from '../screens/superadmin/SAUsersDirectoryScreen';
import SAWhatsAppActivityScreen from '../screens/superadmin/SAWhatsAppActivityScreen';
import SAWhatsAppTemplatesScreen from '../screens/superadmin/SAWhatsAppTemplatesScreen';
import {
  SAMoreMenuScreen,
  SAAutoAssignSettingsScreen,
  SAAnalyticsScreen,
  SAFollowUpsScreen,
  SAAuditLogsScreen,
  SASettingsScreen,
} from '../screens/superadmin/SAOperationsScreens';

import AdminDashboardScreen from '../screens/admin/AdminDashboardScreen';
import AdminMyLeadsScreen from '../screens/admin/AdminMyLeadsScreen';
import AdminLeadDetailsScreen from '../screens/admin/AdminLeadDetailsScreen';
import AdminCallQueueScreen from '../screens/admin/AdminCallQueueScreen';
import AdminLoanToolsScreen from '../screens/admin/AdminLoanToolsScreen';
import AdminNotificationsScreen from '../screens/admin/AdminNotificationsScreen';
import {
  AdminFollowUpsScreen,
  AdminPerformanceScreen,
  AdminCallHistoryScreen,
  AdminProfileScreen,
} from '../screens/admin/AdminOtherScreens';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function SATabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.bluePrimary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { height: 60, paddingBottom: 6, paddingTop: 4 },
        tabBarIcon: ({ color, size }) => {
          const map = {
            SADashboardTab: 'grid',
            SALeadsTab: 'layers',
            SAAssignTab: 'git-compare',
            SAMonitorTab: 'pulse',
            SAMoreTab: 'menu',
          };
          return <Ionicons name={map[route.name] || 'ellipse'} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="SADashboardTab" component={SADashboardScreen} options={{ tabBarLabel: 'Dashboard' }} />
      <Tab.Screen name="SALeadsTab" component={SALeadDatabaseScreen} options={{ tabBarLabel: 'Leads' }} />
      <Tab.Screen name="SAAssignTab" component={SABulkAssignScreen} options={{ tabBarLabel: 'Assign' }} />
      <Tab.Screen name="SAMonitorTab" component={SAActivityMonitorScreen} options={{ tabBarLabel: 'Monitor' }} />
      <Tab.Screen name="SAMoreTab" component={SAMoreMenuScreen} options={{ tabBarLabel: 'More' }} />
    </Tab.Navigator>
  );
}

function AdminTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.bluePrimary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { height: 60, paddingBottom: 6, paddingTop: 4 },
        tabBarIcon: ({ color, size }) => {
          const map = {
            AdminHomeTab: 'home',
            AdminLeadsTab: 'call',
            AdminFollowUpsTab: 'alarm',
            AdminPerfTab: 'stats-chart',
            AdminProfileTab: 'person',
          };
          return <Ionicons name={map[route.name] || 'ellipse'} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="AdminHomeTab" component={AdminDashboardScreen} options={{ tabBarLabel: 'Home' }} />
      <Tab.Screen name="AdminLeadsTab" component={AdminMyLeadsScreen} options={{ tabBarLabel: 'My Leads' }} />
      <Tab.Screen name="AdminFollowUpsTab" component={AdminFollowUpsScreen} options={{ tabBarLabel: 'Follow-ups' }} />
      <Tab.Screen name="AdminPerfTab" component={AdminPerformanceScreen} options={{ tabBarLabel: 'Stats' }} />
      <Tab.Screen name="AdminProfileTab" component={AdminProfileScreen} options={{ tabBarLabel: 'Profile' }} />
    </Tab.Navigator>
  );
}

export default function StaffRootNavigator() {
  const { isAuthenticated, isSuperAdmin, hydrated, trackScreen } = useStaffAuth();
  const navRef = useRef(null);

  if (!hydrated) {
    return <AnimatedLoader fullScreen text="Starting LS Admin…" />;
  }

  return (
    <NavigationContainer
      ref={navRef}
      onStateChange={() => {
        const route = navRef.current?.getCurrentRoute();
        if (route?.name) trackScreen(route.name);
      }}
    >
      {!isAuthenticated ? (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Login" component={LoginScreen} />
        </Stack.Navigator>
      ) : isSuperAdmin ? (
        <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
          <Stack.Screen name="SATabs" component={SATabs} />
          <Stack.Screen name="SAAdmins" component={SAAdminsScreen} />
          <Stack.Screen name="SAExcelImport" component={SAExcelImportScreen} />
          <Stack.Screen name="SAIndividualAssign" component={SAIndividualAssignScreen} />
          <Stack.Screen name="SAReassign" component={SAReassignScreen} />
          <Stack.Screen name="SACallAudit" component={SACallAuditScreen} />
          <Stack.Screen name="SADocuments" component={SADocumentsScreen} />
          <Stack.Screen name="SAUsersDirectory" component={SAUsersDirectoryScreen} />
          <Stack.Screen name="SAWhatsAppActivity" component={SAWhatsAppActivityScreen} />
          <Stack.Screen name="SAWhatsAppTemplates" component={SAWhatsAppTemplatesScreen} />
          <Stack.Screen name="SAAutoAssignSettings" component={SAAutoAssignSettingsScreen} />
          <Stack.Screen name="SAAnalytics" component={SAAnalyticsScreen} />
          <Stack.Screen name="SAFollowUps" component={SAFollowUpsScreen} />
          <Stack.Screen name="SAAuditLogs" component={SAAuditLogsScreen} />
          <Stack.Screen name="SASettings" component={SASettingsScreen} />
          <Stack.Screen name="AdminLeadDetails" component={AdminLeadDetailsScreen} />
          <Stack.Screen name="AdminLoanTools" component={AdminLoanToolsScreen} />
        </Stack.Navigator>
      ) : (
        <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
          <Stack.Screen name="AdminTabs" component={AdminTabs} />
          <Stack.Screen name="AdminLeadDetails" component={AdminLeadDetailsScreen} />
          <Stack.Screen name="AdminCallQueue" component={AdminCallQueueScreen} />
          <Stack.Screen name="AdminLoanTools" component={AdminLoanToolsScreen} />
          <Stack.Screen name="AdminNotifications" component={AdminNotificationsScreen} />
          <Stack.Screen name="AdminCallHistory" component={AdminCallHistoryScreen} />
        </Stack.Navigator>
      )}
    </NavigationContainer>
  );
}

