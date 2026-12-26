import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { AddressSearchInput } from '@/components/AddressSearchInput';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View,
} from 'react-native';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { modal } from '@/components/director/usersStyles';
import { BG, BORDER, CARD, MUTED, RED, TEXT } from './kit/theme';
import { Button, Dropdown, FormCard, Notice, TextField, ToggleField } from './kit';

function getErrorMessage(error: unknown, fallback = 'Something went wrong.') {
  return error instanceof Error ? error.message : fallback;
}

type CreateType = 'staff' | 'wholesale' | 'shop_display';
function CreateUserModal({ visible, type, onClose, onSuccess }: {
  visible: boolean; type: CreateType; onClose: () => void; onSuccess: () => void;
}) {
  const { user: currentUser } = useAuth();
  const canSetSensitiveDetails = currentUser?.role === 'director' || currentUser?.role === 'master';
  const [name, setName]                     = useState('');
  const [email, setEmail]                   = useState('');
  const [password, setPassword]             = useState('');
  const [showPw, setShowPw]                 = useState(false);
  const [companyName, setCompanyName]       = useState('');
  const [abn, setAbn]                       = useState('');
  const [phone, setPhone]                   = useState('');
  const [position, setPosition]             = useState('Crew');
  const [department, setDepartment]         = useState('floor');
  const [employmentStatus, setEmploymentStatus] = useState('casual');
  const [hourlyRate, setHourlyRate]         = useState('');
  const [address, setAddress]               = useState('');
  const [tfn, setTfn]                       = useState('');
  const [isManager, setIsManager]           = useState(false);
  const [loading, setLoading]               = useState(false);
  const [error, setError]                   = useState('');
  const reset = () => {
    setName(''); setEmail(''); setPassword(''); setCompanyName('');
    setAbn(''); setPhone(''); setPosition('Crew'); setDepartment('floor');
    setEmploymentStatus('casual'); setHourlyRate(''); setAddress(''); setTfn('');
    setIsManager(false); setError(''); setLoading(false);
  };
  const handleClose = () => { reset(); onClose(); };
  const handleSubmit = async () => {
    setError('');
    if (!name.trim() || !email.trim() || !password.trim()) {
      setError('Name, email and password are required.'); return;
    }
    if (type === 'wholesale' && !companyName.trim()) {
      setError('Company name is required.'); return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.'); return;
    }
    setLoading(true);
    try {
      if (type === 'staff') {
        const rateVal = hourlyRate.trim() ? Math.round(parseFloat(hourlyRate) * 100) : undefined;
        await api.director.createStaff({
          name: name.trim(), email: email.trim(), password,
          position: position.trim(), department: department.trim(),
          isManager,
          phone: phone.trim() || undefined,
          employmentStatus,
          ...(canSetSensitiveDetails ? {
            hourlyRateCents: rateVal,
            address: address.trim() || undefined,
            taxFileNumber: tfn.trim() || undefined,
          } : {}),
        });
      } else if (type === 'wholesale') {
        await api.director.createWholesale({ name: name.trim(), email: email.trim(), password, companyName: companyName.trim(), abn: abn.trim() || undefined, phone: phone.trim() || undefined });
      } else {
        await api.director.createShopDisplay({ name: name.trim(), email: email.trim(), password, phone: phone.trim() || undefined });
      }
      reset();
      onSuccess();
    } catch (error) {
      setError(getErrorMessage(error, 'Failed to create account.'));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally { setLoading(false); }
  };
  const isStaff = type === 'staff';
  const isShopDisplay = type === 'shop_display';
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: CARD }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[modal.header, { borderBottomColor: BORDER, paddingHorizontal: 18, backgroundColor: BG }]}>
          <Pressable onPress={handleClose} style={modal.closeBtn}>
            <Feather name="x" size={18} color={TEXT} />
          </Pressable>
          <Text accessibilityRole="header" style={[modal.title, { color: TEXT, fontSize: 18 }]}>Add {isStaff ? 'Staff Member' : isShopDisplay ? 'POS Screen Login' : 'Wholesale Customer'}</Text>
        </View>
        <ScrollView style={{ flex: 1, backgroundColor: BG }} contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Notice tone={isStaff ? 'blue' : isShopDisplay ? 'navy' : 'green'} icon={isStaff ? 'users' : isShopDisplay ? 'monitor' : 'briefcase'}
            text={isStaff ? 'New staff account will be pre-approved' : isShopDisplay ? 'Limited counter iPad access only' : 'Wholesale account will be marked approved'} />
          <FormCard title="Account details">
            <TextField label="Full name" value={name} onChangeText={setName} autoCapitalize="words" />
            <TextField label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              <TextField label="Temporary password (min. 8 characters)" value={password} onChangeText={setPassword} secureTextEntry={!showPw} autoComplete="new-password" style={{ flex: 1 }} />
              <Pressable onPress={() => setShowPw(value => !value)} accessibilityLabel={showPw ? 'Hide password' : 'Show password'} style={{ padding: 12 }}>
                <Feather name={showPw ? 'eye-off' : 'eye'} size={17} color={MUTED} />
              </Pressable>
            </View>
          </FormCard>
          {isStaff && (
            <>
              <FormCard title="Contact">
                <TextField label="Phone number (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
                {canSetSensitiveDetails ? <>
                  <AddressSearchInput currentValue={address || undefined} placeholder="Search home address…" onSelect={(r) => {
                    const parts = [r.street, r.suburb, r.state, r.postcode].filter(Boolean);
                    setAddress(parts.join(', '));
                  }} />
                  <TextField label="Home address (optional)" value={address} onChangeText={setAddress} autoCapitalize="words" />
                </> : null}
              </FormCard>
              <FormCard title="Employment">
                <TextField label="Position" value={position} onChangeText={setPosition} autoCapitalize="words" />
                <TextField label="Department" value={department} onChangeText={setDepartment} autoCapitalize="none" />
                <Dropdown items={[
                  { key: 'casual', label: 'Casual' },
                  { key: 'part-time', label: 'Part-time' },
                  { key: 'full-time', label: 'Full-time' },
                ]} value={employmentStatus} onChange={setEmploymentStatus} />
                {canSetSensitiveDetails ? <>
                  <TextField label="Hourly rate (AUD)" value={hourlyRate} onChangeText={setHourlyRate} keyboardType="decimal-pad" />
                  <TextField label="Tax File Number (optional)" value={tfn} onChangeText={setTfn} keyboardType="numeric" secureTextEntry />
                </> : null}
                <ToggleField label="Manager permissions" value={isManager} onChange={setIsManager} />
                <Text style={{ color: MUTED, fontSize: 12 }}>Can view staff timesheets and update geo radius.</Text>
              </FormCard>
            </>
          )}
          {!isStaff && !isShopDisplay && (
            <FormCard title="Company details">
              <TextField label="Company name" value={companyName} onChangeText={setCompanyName} autoCapitalize="words" />
              <TextField label="ABN (optional)" value={abn} onChangeText={setAbn} keyboardType="numeric" />
              <TextField label="Phone (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            </FormCard>
          )}
          {error ? <Notice tone="red" text={error} /> : null}
          <Button title={`Create ${isStaff ? 'staff account' : isShopDisplay ? 'POS screen login' : 'wholesale account'}`} onPress={handleSubmit} loading={loading} disabled={loading} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export { CreateUserModal };
