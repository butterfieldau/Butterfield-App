import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export async function downloadExportFile({
  url,
  token,
  filename,
  mimeType,
  title,
}: {
  url: string;
  token: string | null;
  filename: string;
  mimeType: string;
  title: string;
}): Promise<{ shared: boolean; uri?: string }> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token ?? ''}` },
  });

  if (!response.ok) {
    const body = await response.text();
    let message = body;
    try {
      const parsed = JSON.parse(body);
      message = parsed.error ?? parsed.message ?? body;
    } catch {
      // Keep the server's plain-text error if it did not return JSON.
    }
    throw new Error(message || `Export failed (HTTP ${response.status}).`);
  }

  if (Platform.OS === 'web') {
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return { shared: true };
  }

  const file = new File(Paths.cache, filename);
  file.write(new Uint8Array(await response.arrayBuffer()));
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType,
      dialogTitle: title,
      UTI: mimeType === 'text/csv'
        ? 'public.comma-separated-values-text'
        : 'com.microsoft.excel.xlsx',
    });
    return { shared: true, uri: file.uri };
  }
  return { shared: false, uri: file.uri };
}
