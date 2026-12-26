/**
 * TableQrModal — full-screen QR code viewer for a single dining table.
 * Tapped from the Tables tab of the Store Editor. Shows the canonical table
 * URL encoded as a QR code. The Share button captures the QR as a PNG and
 * invokes the native share sheet so directors can AirDrop / email it to print.
 */

import React, { useRef, useState } from 'react';
import {
  Alert, Modal, Share, StyleSheet, Text, View,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import QRCode from 'react-native-qrcode-svg';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';

import { Body, Button, Card, HeaderButton, Notice, Touch } from '@/components/director/kit';
import * as T from '@/components/director/kit/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  tableLabel: string;     // display name, e.g. "Table 4" or "Bar 1"
  qrUrl: string;          // canonical URL to encode
}

export function TableQrModal({ visible, onClose, tableLabel, qrUrl }: Props) {
  const svgRef = useRef<any>(null);
  const [sharing, setSharing] = useState(false);

  const handleShare = async () => {
    if (Platform.OS === 'web') {
      // react-native-svg's native toDataURL method isn't available on web.
      const svg = document.querySelector('#table-qr-image svg');
      if (!svg) { Alert.alert('QR unavailable', 'Please reopen this table QR code.'); return; }
      const data = new XMLSerializer().serializeToString(svg);
      const url = URL.createObjectURL(new Blob([data], { type: 'image/svg+xml' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${tableLabel.replace(/[^a-z0-9]/gi, '-')}-qr.svg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      return;
    }
    if (!svgRef.current) {
      // Fallback: share the URL as text
      await Share.share({ message: `${tableLabel} QR code link:\n${qrUrl}` });
      return;
    }
    setSharing(true);
    try {
      svgRef.current.toDataURL(async (base64Data: string) => {
        try {
          const fileUri = FileSystem.cacheDirectory + `table-qr-${Date.now()}.png`;
          // base64Data from react-native-qrcode-svg is the raw base64 (no data: prefix)
          await FileSystem.writeAsStringAsync(fileUri, base64Data, {
            encoding: FileSystem.EncodingType.Base64,
          });
          const canShare = await Sharing.isAvailableAsync();
          if (canShare) {
            await Sharing.shareAsync(fileUri, {
              mimeType: 'image/png',
              dialogTitle: `${tableLabel} QR Code`,
            });
          } else {
            // Fallback on platforms where file sharing isn't available
            await Share.share({ message: `${tableLabel} QR code link:\n${qrUrl}` });
          }
        } catch (err: any) {
          Alert.alert('Share failed', err?.message ?? 'Could not share the QR code.');
        } finally {
          setSharing(false);
        }
      });
    } catch {
      setSharing(false);
      await Share.share({ message: `${tableLabel} QR code link:\n${qrUrl}` });
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={st.root}>
        {/* Header */}
        <View style={st.header}>
          <HeaderButton icon="x" label="Close QR code" onPress={onClose} />
          <Text style={st.headerTitle}>Table QR Code</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Content */}
        <Body contentStyle={st.body}>
          {/* QR card */}
          <View nativeID="table-qr-image">
          <Card style={st.qrCard}>
            <QRCode
              value={qrUrl || ' '}
              size={220}
              color={T.NAVY}
              backgroundColor={T.CARD}
              getRef={(ref: any) => { svgRef.current = ref; }}
              ecl="M"
            />
          </Card>
          </View>

          {/* Label */}
          <Text style={st.tableLabel}>{tableLabel}</Text>
          <Text style={st.urlText} numberOfLines={2}>{qrUrl}</Text>

          {/* Instructions */}
          <Notice tone="blue" icon="info" text="Customers scan this QR code to order from their table. Tap Share to save or send the image for printing." />

          {/* Share button */}
          <Button onPress={handleShare} loading={sharing}
            title={Platform.OS === 'web' ? 'Download QR (SVG)' : 'Share QR Code'} icon="share-2" disabled={sharing} />

          {/* Copy URL button */}
          <Touch
            onPress={async () => {
              if (Platform.OS !== 'web') {
                await Share.share({ message: qrUrl, title: `${tableLabel} table ordering link` });
                return;
              }
              try {
                await navigator.clipboard.writeText(qrUrl);
                Alert.alert('Link copied', 'The table ordering link has been copied to your clipboard.');
              } catch {
                Alert.alert('Table ordering link', qrUrl);
              }
            }}
            label="Copy table ordering link"
            style={st.copyBtn}
          >
            <Feather name="link" size={15} color={T.BLUE} />
            <Text style={st.copyBtnText}>Copy Link</Text>
          </Touch>
        </Body>
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  root:       { flex: 1, backgroundColor: T.BG },
  header:     {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: 14,
    backgroundColor: T.BG, borderBottomWidth: 1, borderBottomColor: T.BORDER,
  },
  headerTitle:{ fontWeight: '700', fontSize: 18, color: T.NAVY },
  body:       { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingTop: 40, gap: 16 },
  qrCard:     {
    padding: 24,
  },
  tableLabel: { fontSize: 24, fontWeight: '800', color: T.NAVY, textAlign: 'center', marginTop: 8 },
  urlText:    { fontSize: 11, color: T.MUTED, textAlign: 'center', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', maxWidth: '100%' },
  copyBtn:    {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderRadius: T.RADIUS.button, paddingVertical: 13, paddingHorizontal: 24,
    borderWidth: 1, borderColor: T.BORDER, backgroundColor: T.CARD, width: '100%',
  },
  copyBtnText:{ fontSize: 15, fontWeight: '600', color: T.BLUE },
});
