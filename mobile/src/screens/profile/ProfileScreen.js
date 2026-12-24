import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Switch,
  Image,
  StyleSheet,
  Alert,
  Modal,
} from 'react-native';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import ScreenShell from '../../components/ScreenShell';
import BrandHeader from '../../components/BrandHeader';
import GradientButton from '../../components/GradientButton';
import { ProfileHeroDecor } from '../../components/BrandMarks';
import { useAuth } from '../../services/authContext';
import { colors } from '../../theme/colors';
import { radii, shadows } from '../../theme/spacing';

export default function ProfileScreen({ navigation }) {
  const { user, updateUser, logout } = useAuth();
  const [notifEnabled, setNotifEnabled] = useState(user?.notificationsEnabled !== false);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState(user?.fullName || '');
  const [editEmail, setEditEmail] = useState(user?.email || '');
  const [editPhone, setEditPhone] = useState(user?.phone || '');

  const openEditModal = () => {
    setEditName(user?.fullName || '');
    setEditEmail(user?.email || '');
    setEditPhone(user?.phone || '');
    setEditOpen(true);
  };

  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      Alert.alert('Name Required', 'Please enter your full name.');
      return;
    }
    try {
      await updateUser({
        fullName: editName.trim(),
        email: editEmail.trim(),
        phone: editPhone.trim(),
      });
      setEditOpen(false);
    } catch (err) {
      Alert.alert('Update Failed', err.message || 'Unable to save profile changes.');
    }
  };

  const handleToggleNotif = async (val) => {
    setNotifEnabled(val);
    try {
      await updateUser({ notificationsEnabled: val });
    } catch (err) {
      setNotifEnabled(!val);
      Alert.alert('Update Failed', err.message || 'Unable to save preference.');
    }
  };

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => logout() },
    ]);
  };

  const isAdmin = user?.role === 'admin';

  const menuItems = [
    ...(isAdmin
      ? [
          {
            key: 'admin_calling',
            icon: 'call',
            title: 'Admin Calling Data',
            sub: 'Upload Excel, follow-ups & lead marking',
            isAdminHighlight: true,
            onPress: () => navigation.navigate('AdminCalling'),
          },
        ]
      : []),
    {
      key: 'enquiries',
      icon: 'document-text',
      title: 'My Loan Enquiries',
      sub: 'View your submitted loan enquiries and status',
      onPress: () => navigation.navigate('ApplicationsTab'),
    },
    {
      key: 'apps',
      icon: 'reader',
      title: 'My Applications',
      sub: 'Track your loan applications',
      onPress: () => navigation.navigate('ApplicationsTab'),
    },
    {
      key: 'docs',
      icon: 'folder',
      title: 'Documents',
      sub: 'Manage your uploaded documents',
      onPress: () => Alert.alert('Documents', 'Aadhaar, PAN, Income Proof, and Address Proof are collected securely during application review.'),
    },
    {
      key: 'notif',
      icon: 'notifications',
      title: 'Notifications',
      sub: 'Manage your notification preferences',
      isToggle: true,
    },
    {
      key: 'security',
      icon: 'shield-checkmark',
      title: 'Security & Privacy',
      sub: 'Update your password and security settings',
      onPress: () => navigation.navigate('ForgotPassword'),
    },
    {
      key: 'support',
      icon: 'headset',
      title: 'Help & Support',
      sub: 'Get help or contact our support team',
      onPress: () => navigation.navigate('HelpSupport'),
    },
    {
      key: 'about',
      icon: 'information-circle',
      title: 'About Loan Solutions',
      sub: 'Know more about our platform',
      onPress: () => Alert.alert('Loan Solutions', 'Your Dream • Our Support.\nA DSA platform connecting you with trusted banks & NBFCs across India.'),
    },
  ];

  return (
    <ScreenShell>
      <BrandHeader
        showBack
        onBack={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('MainTabs', { screen: 'HomeTab' }))}
        showHome
        onHome={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })}
      />

      {/* Hero Title + Avatar Art */}
      <View style={styles.heroRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.titleNavy}>Profile &amp;</Text>
          <Text style={styles.titleTeal}>Settings</Text>
          <Text style={styles.subtitle}>Manage your account, view your details and preferences</Text>
        </View>
        <ProfileHeroDecor>
          <View style={styles.heroAvatarWrap}>
            <Image
              source={require('../../../assets/illustrations/profile-avatar.png')}
              style={styles.heroAvatar}
              resizeMode="cover"
            />
            <TouchableOpacity style={styles.editBadge} onPress={openEditModal} activeOpacity={0.8}>
              <Ionicons name="pencil" size={14} color={colors.white} />
            </TouchableOpacity>
          </View>
        </ProfileHeroDecor>
      </View>

      {/* Your Profile Card */}
      <View style={styles.profileCard}>
        <Text style={styles.cardTitle}>Your Profile</Text>
        <View style={styles.profileRow}>
          <Image
            source={require('../../../assets/illustrations/profile-avatar.png')}
            style={styles.smallAvatar}
            resizeMode="cover"
          />
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.userName}>{user?.fullName || 'User'}</Text>
            <View style={styles.userMetaRow}>
              <Ionicons name="mail" size={12} color={colors.bluePrimary} />
              <Text style={styles.userMeta} numberOfLines={1}>{user?.email || '—'}</Text>
            </View>
            <View style={styles.userMetaRow}>
              <Ionicons name="call" size={12} color={colors.bluePrimary} />
              <Text style={styles.userMeta}>{user?.phone ? `+91 ${String(user.phone).replace(/^\+?91\s?/, '')}` : '—'}</Text>
            </View>
          </View>

          <View style={styles.profileRight}>
            <View style={styles.verifiedBadge}>
              <Ionicons name="checkmark-circle" size={14} color={colors.greenWhatsApp} />
              <Text style={styles.verifiedText}>Profile Verified</Text>
            </View>
            <TouchableOpacity style={styles.editBtn} onPress={openEditModal}>
              <Text style={styles.editBtnText}>Edit Profile</Text>
              <Ionicons name="chevron-forward" size={13} color={colors.navy} />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Account Options */}
      <View style={styles.optionsHead}>
        <Ionicons name="grid" size={18} color={colors.bluePrimary} />
        <Text style={styles.optionsTitle}>Account Options</Text>
      </View>

      <View style={{ gap: 7 }}>
        {menuItems.map((item) => (
          <TouchableOpacity
            key={item.key}
            style={[styles.optionRow, item.isAdminHighlight && styles.adminOptionRow]}
            activeOpacity={item.isToggle ? 1 : 0.78}
            onPress={item.isToggle ? undefined : item.onPress}
          >
            <View style={[styles.optIconBox, item.isAdminHighlight && styles.adminIconBox]}>
              <Ionicons
                name={item.icon}
                size={20}
                color={item.isAdminHighlight ? colors.white : colors.bluePrimary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.optTitle}>{item.title}</Text>
                {item.isAdminHighlight && (
                  <View style={styles.adminBadge}>
                    <Text style={styles.adminBadgeText}>ADMIN</Text>
                  </View>
                )}
              </View>
              <Text style={styles.optSub}>{item.sub}</Text>
            </View>
            {item.isToggle ? (
              <Switch
                value={notifEnabled}
                onValueChange={handleToggleNotif}
                trackColor={{ false: '#CBD5E1', true: colors.bluePrimary }}
                thumbColor={colors.white}
              />
            ) : (
              <Ionicons name="chevron-forward" size={18} color={colors.navy} />
            )}
          </TouchableOpacity>
        ))}

        {/* Red Logout Row */}
        <TouchableOpacity style={styles.logoutRow} onPress={handleLogout} activeOpacity={0.8}>
          <View style={styles.logoutIconBox}>
            <Ionicons name="log-out-outline" size={22} color={colors.danger} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.logoutTitle}>Logout</Text>
            <Text style={styles.logoutSub}>Sign out from your account</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.danger} />
        </TouchableOpacity>
      </View>

      {/* Bottom Trust Strip */}
      <View style={styles.trustPill}>
        <View style={styles.trustHalf}>
          <Ionicons name="shield-checkmark" size={18} color={colors.tealPrimary} />
          <Text style={styles.trustText}>Your data is secure with us</Text>
        </View>
        <View style={styles.trustDiv} />
        <View style={styles.trustHalf}>
          <FontAwesome5 name="handshake" size={15} color={colors.bluePrimary} />
          <Text style={styles.trustText}>Trusted by millions</Text>
        </View>
      </View>

      {/* Edit Profile Modal */}
      <Modal visible={editOpen} transparent animationType="fade" onRequestClose={() => setEditOpen(false)}>
        <TouchableOpacity style={styles.modalBg} activeOpacity={1} onPress={() => setEditOpen(false)}>
          <TouchableOpacity style={styles.modalCard} activeOpacity={1} onPress={() => {}}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={styles.modalTitle}>Edit Profile</Text>
              <TouchableOpacity onPress={() => setEditOpen(false)}>
                <Ionicons name="close" size={22} color={colors.navy} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalLabel}>Full Name</Text>
            <TextInput style={styles.modalInput} value={editName} onChangeText={setEditName} placeholder="Full Name" />
            <Text style={styles.modalLabel}>Email Address</Text>
            <TextInput style={styles.modalInput} value={editEmail} onChangeText={setEditEmail} placeholder="Email" keyboardType="email-address" autoCapitalize="none" />
            <Text style={styles.modalLabel}>Mobile Number</Text>
            <TextInput style={styles.modalInput} value={editPhone} onChangeText={setEditPhone} placeholder="+91 ..." keyboardType="phone-pad" />
            <GradientButton title="Save Changes" onPress={handleSaveProfile} height={46} style={{ marginTop: 10 }} />
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 10 },
  titleNavy: { fontSize: 27, fontWeight: '800', color: colors.navy, lineHeight: 30 },
  titleTeal: { fontSize: 28, fontWeight: '800', color: colors.tealPrimary, lineHeight: 32 },
  subtitle: { fontSize: 12.5, color: colors.textSecondary, marginTop: 4, lineHeight: 17 },
  heroAvatarWrap: { position: 'relative' },
  heroAvatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 3.5,
    borderColor: colors.bluePrimary,
  },
  editBadge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.bluePrimary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
  },
  profileCard: {
    backgroundColor: '#EAF3FF',
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 13,
    ...shadows.soft,
  },
  cardTitle: { fontSize: 14.5, fontWeight: '800', color: colors.navy, marginBottom: 8 },
  profileRow: { flexDirection: 'row', alignItems: 'center' },
  smallAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderColor: colors.white,
    marginRight: 10,
  },
  userName: { fontSize: 15, fontWeight: '800', color: colors.navy },
  userMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  userMeta: { fontSize: 11, color: colors.textSecondary, fontWeight: '500' },
  profileRight: { borderLeftWidth: 1, borderLeftColor: colors.divider, paddingLeft: 10, gap: 6, alignItems: 'center' },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.greenTint,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  verifiedText: { fontSize: 10, fontWeight: '700', color: colors.greenText },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1.2,
    borderColor: colors.bluePrimary,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: colors.white,
  },
  editBtnText: { fontSize: 11, fontWeight: '700', color: colors.navy },
  optionsHead: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 14, marginBottom: 8 },
  optionsTitle: { fontSize: 16, fontWeight: '800', color: colors.navy },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  optIconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: colors.blueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminOptionRow: {
    backgroundColor: '#EEF6FF',
    borderColor: colors.bluePrimary,
    borderWidth: 1.3,
  },
  adminIconBox: {
    backgroundColor: colors.bluePrimary,
  },
  adminBadge: {
    backgroundColor: colors.tealPrimary,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  adminBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: 0.5,
  },
  optTitle: { fontSize: 13.5, fontWeight: '800', color: colors.navy },
  optSub: { fontSize: 11, color: colors.textSecondary, marginTop: 1 },
  logoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.dangerTint,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 10,
    marginTop: 4,
  },
  logoutIconBox: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  logoutTitle: { fontSize: 14, fontWeight: '800', color: colors.danger },
  logoutSub: { fontSize: 11, color: '#B91C1C', marginTop: 1 },
  trustPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.blueTint,
    borderRadius: radii.pill,
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginTop: 12,
  },
  trustHalf: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  trustText: { fontSize: 11, fontWeight: '700', color: colors.navy },
  trustDiv: { width: 1, height: 18, backgroundColor: colors.divider },
  modalBg: { flex: 1, backgroundColor: 'rgba(11,34,83,0.45)', justifyContent: 'center', padding: 22 },
  modalCard: { backgroundColor: colors.white, borderRadius: radii.xl, padding: 18, ...shadows.card },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.navy },
  modalLabel: { fontSize: 12, fontWeight: '700', color: colors.navy, marginBottom: 4, marginTop: 8 },
  modalInput: {
    borderWidth: 1.2,
    borderColor: colors.border,
    borderRadius: radii.md,
    height: 44,
    paddingHorizontal: 12,
    fontSize: 14,
    color: colors.navy,
  },
});

