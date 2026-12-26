import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { Button, FormCard, TextField } from '@/components/director/kit';
import { BG, NAVY } from '@/components/director/kit/theme';

export type LeaveReviewTarget = { id: string; staffName: string; action: 'approve' | 'reject' };

export default function LeaveReviewModal({
  target, note, saving, onClose, onChangeNote, onSubmit,
}: {
  target: LeaveReviewTarget | null;
  note: string;
  saving: boolean;
  onClose: () => void;
  onChangeNote: (value: string) => void;
  onSubmit: () => void;
}) {
  const approving = target?.action === 'approve';
  return (
    <Modal visible={!!target} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: `${NAVY}80`, justifyContent: 'flex-end' }} onPress={onClose}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable onPress={() => {}} style={{ backgroundColor: BG, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18 }}>
            <FormCard title={`${approving ? 'Approve' : 'Reject'} leave · ${target?.staffName ?? ''}`}>
              <TextField
                label="Note (optional)"
                value={note}
                onChangeText={onChangeNote}
                placeholder={approving ? 'e.g. Enjoy your break!' : 'e.g. Insufficient notice period'}
                multiline
                autoFocus
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <View style={{ flexGrow: 1, flexBasis: 100 }}>
                  <Button title="Cancel" kind="secondary" onPress={onClose} />
                </View>
                <View style={{ flexGrow: 1, flexBasis: 100 }}>
                  <Button
                    title={approving ? 'Approve' : 'Reject'}
                    kind={approving ? 'primary' : 'danger'}
                    loading={saving}
                    onPress={onSubmit}
                  />
                </View>
              </View>
            </FormCard>
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}
