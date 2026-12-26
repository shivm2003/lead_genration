import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, ScrollView, TouchableOpacity, Modal, Alert, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import GradientButton from './GradientButton';
import { staffStyles } from './StaffUI';
import { useToast } from './ToastProvider';
import { useStaffAuth } from '../services/staffAuthContext';
import { staffApi } from '../services/staffApi';
import { colors } from '../theme/colors';

const LOAN_TYPES = [
  'Home Loan',
  'Loan Against Property',
  'Personal Loan',
  'Business Loan',
  'Vehicle Loan',
  'Education Loan',
  'Gold Loan',
  'General',
];

const EMPLOYMENT_TYPES = ['Salaried', 'Self-Employed', 'Business Owner', 'Professional'];

export default function CreateLeadModal({ visible, onClose, onCreated }) {
  const { token, isSuperAdmin } = useStaffAuth();
  const toast = useToast();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [alternateMobile, setAlternateMobile] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');
  const [loanType, setLoanType] = useState('Home Loan');
  const [loanAmount, setLoanAmount] = useState('');
  const [employmentType, setEmploymentType] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [remarks, setRemarks] = useState('');
  const [assignedAdminId, setAssignedAdminId] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setFullName('');
    setPhone('');
    setAlternateMobile('');
    setEmail('');
    setCity('');
    setState('');
    setPincode('');
    setLoanType('Home Loan');
    setLoanAmount('');
    setEmploymentType('');
    setCompanyName('');
    setRemarks('');
    setAssignedAdminId(null);

    if (isSuperAdmin && token) {
      staffApi
        .getAdmins(token)
        .then((r) => setAdmins((r.admins || []).filter((a) => a.isActive)))
        .catch(() => setAdmins([]));
    }
  }, [visible, isSuperAdmin, token]);

  const submit = async (allowDuplicate = false) => {
    const cleanPhone = phone.replace(/\D/g, '').slice(-10);
    if (!fullName.trim()) {
      toast.show('Customer name is required', 'error');
      return;
    }
    if (cleanPhone.length !== 10) {
      toast.show('Enter a valid 10-digit mobile number', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await staffApi.createLead(token, {
        fullName: fullName.trim(),
        phone: cleanPhone,
        alternateMobile: alternateMobile.replace(/\D/g, '').slice(-10) || undefined,
        email: email.trim() || undefined,
        city: city.trim() || undefined,
        state: state.trim() || undefined,
        pincode: pincode.trim() || undefined,
        loanType,
        loanAmount: loanAmount.trim() || undefined,
        employmentType: employmentType || undefined,
        companyName: companyName.trim() || undefined,
        remarks: remarks.trim() || undefined,
        assignedAdminId: isSuperAdmin ? assignedAdminId : undefined,
        allowDuplicate,
      });
      toast.show(`Lead #${res.lead?.id} created`, 'success');
      onCreated?.(res.lead);
      onClose?.();
    } catch (err) {
      if (err.status === 409) {
        Alert.alert(
          'Duplicate Mobile Number',
          err.message || 'A lead with this mobile number already exists.',
          [
            { text: 'Cancel', style: 'cancel' },
            ...(isSuperAdmin ? [{ text: 'Create Anyway', onPress: () => submit(true) }] : []),
          ]
        );
      } else {
        toast.show(err.message || 'Failed to create lead', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={staffStyles.modalBg} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={staffStyles.modalSheet}>
          <View style={staffStyles.modalHead}>
            <View>
              <Text style={staffStyles.modalTitle}>Create New Lead</Text>
              <Text style={styles.sub}>
                {isSuperAdmin ? 'Assign directly or keep in unassigned pool' : 'Automatically assigned to your My Leads'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.navy} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ maxHeight: 460 }} keyboardShouldPersistTaps="handled">
            <Text style={staffStyles.label}>Customer Name *</Text>
            <TextInput style={staffStyles.input} value={fullName} onChangeText={setFullName} placeholder="Full name" />

            <Text style={staffStyles.label}>Mobile Number *</Text>
            <TextInput
              style={staffStyles.input}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              maxLength={13}
              placeholder="10-digit mobile number"
            />

            <Text style={staffStyles.label}>Loan Type</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {LOAN_TYPES.map((lt) => (
                <TouchableOpacity
                  key={lt}
                  style={[staffStyles.chip, loanType === lt && staffStyles.chipActive]}
                  onPress={() => setLoanType(lt)}
                >
                  <Text style={[staffStyles.chipText, loanType === lt && staffStyles.chipTextActive]}>{lt}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={staffStyles.label}>Loan Amount (₹)</Text>
            <TextInput
              style={staffStyles.input}
              value={loanAmount}
              onChangeText={setLoanAmount}
              keyboardType="numeric"
              placeholder="e.g. 2500000"
            />

            <View style={staffStyles.row}>
              <View style={{ flex: 1 }}>
                <Text style={staffStyles.label}>City</Text>
                <TextInput style={staffStyles.input} value={city} onChangeText={setCity} placeholder="City" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={staffStyles.label}>Pincode</Text>
                <TextInput
                  style={staffStyles.input}
                  value={pincode}
                  onChangeText={setPincode}
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholder="400001"
                />
              </View>
            </View>

            <Text style={staffStyles.label}>State</Text>
            <TextInput style={staffStyles.input} value={state} onChangeText={setState} placeholder="State" />

            <Text style={staffStyles.label}>Employment Type</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {EMPLOYMENT_TYPES.map((emp) => (
                <TouchableOpacity
                  key={emp}
                  style={[staffStyles.chip, employmentType === emp && staffStyles.chipActive]}
                  onPress={() => setEmploymentType((prev) => (prev === emp ? '' : emp))}
                >
                  <Text style={[staffStyles.chipText, employmentType === emp && staffStyles.chipTextActive]}>{emp}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={staffStyles.label}>Company / Business Name</Text>
            <TextInput style={staffStyles.input} value={companyName} onChangeText={setCompanyName} placeholder="Optional" />

            <View style={staffStyles.row}>
              <View style={{ flex: 1 }}>
                <Text style={staffStyles.label}>Alternate Mobile</Text>
                <TextInput
                  style={staffStyles.input}
                  value={alternateMobile}
                  onChangeText={setAlternateMobile}
                  keyboardType="phone-pad"
                  placeholder="Optional"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={staffStyles.label}>Email</Text>
                <TextInput
                  style={staffStyles.input}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="Optional"
                />
              </View>
            </View>

            {isSuperAdmin && (
              <>
                <Text style={staffStyles.label}>Assign To Admin (optional)</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  <TouchableOpacity
                    style={[staffStyles.chip, !assignedAdminId && staffStyles.chipActive]}
                    onPress={() => setAssignedAdminId(null)}
                  >
                    <Text style={[staffStyles.chipText, !assignedAdminId && staffStyles.chipTextActive]}>Unassigned</Text>
                  </TouchableOpacity>
                  {admins.map((a) => (
                    <TouchableOpacity
                      key={a.id}
                      style={[staffStyles.chip, assignedAdminId === a.id && staffStyles.chipActive]}
                      onPress={() => setAssignedAdminId(a.id)}
                    >
                      <Text style={[staffStyles.chipText, assignedAdminId === a.id && staffStyles.chipTextActive]}>
                        {a.fullName}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </>
            )}

            <Text style={staffStyles.label}>Initial Remark / Notes</Text>
            <TextInput
              style={[staffStyles.input, staffStyles.textarea]}
              multiline
              value={remarks}
              onChangeText={setRemarks}
              placeholder="Customer requirement notes…"
            />
          </ScrollView>

          <GradientButton
            title={saving ? 'Creating Lead…' : 'Create Lead'}
            onPress={() => submit(false)}
            disabled={saving}
            height={46}
            style={{ marginTop: 12 }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sub: { fontSize: 11.5, color: colors.textSecondary, marginTop: 1 },
});

