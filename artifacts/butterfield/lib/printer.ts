import { api, type ApiOrder, type ApiOrderItem } from './api';
import { starOpenDrawer, starDirectSend } from './starSdk';
import { Platform } from 'react-native';

export interface PrintJob {
  orderId: string;
  orderNumber?: string;
  customerName: string;
  type: 'pickup' | 'delivery';
  items: Array<{
    name: string;
    quantity: number;
    unitPriceCents: number;
    variantName?: string;
    options?: string[];
    notes?: string;
  }>;
  totalCents: number;
  discountCents?: number;
  surchargeCents?: number;
  loyaltyPointsEarned?: number;
  notes?: string;
  printerBrand?: 'epson' | 'star';
  scheduledFor?: Date | null;
  jobType?: 'receipt' | 'tax_invoice' | 'register_summary';
  paymentMethod?: string;
  splitPayments?: Array<{ method: string; amountCents: number }> | null;
  autoDrawer?: boolean;
  drawerPin?: 0 | 1;
  invoiceBusinessName?:  string;
  invoiceBusinessLine1?: string;
  invoiceBusinessLine2?: string;
  invoiceAbn?:           string;
  invoiceWebsite?:       string;
  invoiceNumber?:        string;
}

export interface RegisterSummaryPrintJob {
  title: string;
  lines: string[];
  printerBrand?: 'epson' | 'star';
  jobType?: 'register_summary';
}

export interface LinklyReceiptPrintJob {
  title?: string;
  lines: string[];
  printerBrand?: 'epson' | 'star';
  jobType?: 'linkly_receipt';
}

type PrintableOrder = Partial<ApiOrder> & {
  customerName?: string | null;
  contactName?: string | null;
  email?: string | null;
  deliveryType?: string | null;
};

function toPrintableItem(item: ApiOrderItem): PrintJob['items'][number] {
  const printableItem = item as ApiOrderItem & { notes?: string | null; qty?: number | null };
  const quantity = Number(item.quantity ?? printableItem.qty ?? 1) || 1;
  const unitPriceCents = Number(item.unitPriceCents ?? (item as any).unitCents ?? item.totalPriceCents ?? (item as any).lineCents ?? 0) || 0;
  const name = item.productName ?? 'Item';
  const variantName = item.variantName ?? undefined;
  const options = (item.selectedOptions ?? [])
    .map(o => o.optionName ?? o.textValue ?? '')
    .filter(Boolean) as string[];
  const notes = printableItem.notes?.trim() || undefined;
  return { name, quantity, unitPriceCents, variantName, options: options.length > 0 ? options : undefined, notes };
}

export function orderToPrintJob(order: PrintableOrder, printerBrand?: 'epson' | 'star'): PrintJob {
  const items = Array.isArray(order?.items) ? order.items : [];
  return {
    orderId: order?.id ?? 'unknown-order',
    orderNumber: order?.orderNumber ?? undefined,
    customerName: order?.customerName ?? order?.contactName ?? order?.email ?? 'Customer',
    type: (order?.type === 'delivery' || order?.deliveryType === 'delivery') ? 'delivery' : 'pickup',
    items: items.map(toPrintableItem),
    totalCents: Number(order?.totalCents ?? 0) || 0,
    discountCents: Number(order?.discountCents ?? 0) || 0,
    loyaltyPointsEarned: Number(order?.loyaltyPointsEarned ?? 0) || 0,
    notes: order?.notes ?? '',
    scheduledFor: order?.scheduledFor ? new Date(order.scheduledFor) : null,
    printerBrand: printerBrand ?? 'epson',
  };
}

/**
 * Sends a test receipt directly from the device to the printer.
 *
 * The cloud API server cannot reach a local-network printer (192.168.0.x is
 * unreachable from the internet). Instead:
 *   1. We ask the server to build the ESC/POS bytes (it knows nothing about TCP).
 *   2. We deliver the bytes ourselves — the device IS on the same LAN.
 *
 * Star printers: delivered via react-native-star-io10 StarXpand SDK (iOS-native).
 * Epson printers: delivered via react-native-tcp-socket (raw TCP port 9100).
 *
 * Dynamic imports ensure neither native module is evaluated at screen load time —
 * only when the user actually triggers a print action.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type BytesFetcher = (job?: any) => Promise<{ data: { bytes: string } }>;


export async function sendTestPrint(printerIp: string, printerPort = 9100, printerBrand: 'epson' | 'star' = 'epson', fetchBytes: BytesFetcher = api.director.printerBytes): Promise<void> {
  return sendPrinterBytes(printerIp, printerPort, await fetchBytes({ printerBrand }), printerBrand);
}

export async function sendReceiptPrint(job: PrintJob, printerIp: string, printerPort = 9100, fetchBytes: BytesFetcher = api.director.printerBytes): Promise<void> {
  await sendPrinterBytes(printerIp, printerPort, await fetchBytes(job), job.printerBrand);
}

// Session-level cache for invoice identity settings. Fetched once per session;
// reset on next app launch. Falls back to built-in defaults if fetch fails.
let _invoiceSettingsCache: Record<string, string> | null = null;

async function getInvoiceSettingsCached(): Promise<Record<string, string>> {
  if (_invoiceSettingsCache) return _invoiceSettingsCache;
  try {
    const res = await api.shopDisplay.getInvoiceSettings();
    _invoiceSettingsCache = res.data ?? {};
  } catch {
    _invoiceSettingsCache = {};
  }
  return _invoiceSettingsCache;
}

export function clearInvoiceSettingsCache() {
  _invoiceSettingsCache = null;
}

export async function sendTaxInvoicePrint(job: PrintJob, printerIp: string, printerPort = 9100, fetchBytes: BytesFetcher = api.director.printerBytes): Promise<void> {
  const inv = await getInvoiceSettingsCached();
  const enrichedJob = {
    ...job,
    jobType: 'tax_invoice' as const,
    invoiceBusinessName:  inv['invoice_business_name']  ?? job.invoiceBusinessName,
    invoiceBusinessLine1: inv['invoice_business_line1'] ?? job.invoiceBusinessLine1,
    invoiceBusinessLine2: inv['invoice_business_line2'] ?? job.invoiceBusinessLine2,
    invoiceAbn:           inv['invoice_abn']            ?? job.invoiceAbn,
    invoiceWebsite:       inv['invoice_website']        ?? job.invoiceWebsite,
  };
  return sendPrinterBytes(printerIp, printerPort, await fetchBytes(enrichedJob), job.printerBrand);
}

export async function sendRegisterSummaryPrint(job: RegisterSummaryPrintJob, printerIp: string, printerPort = 9100, fetchBytes: BytesFetcher = api.director.printerBytes): Promise<void> {
  return sendPrinterBytes(printerIp, printerPort, await fetchBytes({ ...job, jobType: 'register_summary' }), job.printerBrand);
}

export async function sendLinklyReceiptPrint(job: LinklyReceiptPrintJob, printerIp: string, printerPort = 9100, fetchBytes: BytesFetcher = api.director.printerBytes): Promise<void> {
  return sendPrinterBytes(printerIp, printerPort, await fetchBytes({ ...job, jobType: 'linkly_receipt' }), job.printerBrand);
}

/**
 * Open the cash drawer.
 *
 * Star MCP30: routed through the StarXpand SDK — opens the connection, fires
 * the drawer pulse via CommandBuilder (reliable, no raw TCP teardown race).
 *
 * Epson: fetches drawer bytes from the API server and sends via raw TCP.
 */
export async function sendOpenDrawer(printerIp: string, printerPort = 9100, fetchBytes: BytesFetcher = api.director.printerBytes, drawerPin: 0 | 1 = 0, printerBrand?: 'epson' | 'star'): Promise<void> {
  if (printerBrand === 'star') {
    return starOpenDrawer(printerIp, drawerPin);
  }
  return sendPrinterBytes(printerIp, printerPort, await fetchBytes({ jobType: 'open_drawer', drawerPin, printerBrand }), printerBrand);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Deliver ESC/POS bytes to the printer using the appropriate transport.
 *
 * Star printers use the StarXpand SDK (react-native-star-io10) — avoids the
 * iOS 26 local-network permission gate and TCP teardown timing issues.
 *
 * Epson printers use a raw TCP socket (react-native-tcp-socket).
 */
async function sendPrinterBytes(printerIp: string, printerPort: number, result: { data: { bytes: string } }, printerBrand?: 'epson' | 'star'): Promise<void> {
  if (Platform.OS === 'web') throw new Error('Receipt printer TCP commands require the installed Butterfield app on the store network. Browser Print / Save as PDF does not operate a receipt printer or cash drawer.');
  const bytes = base64ToUint8Array(result.data.bytes);

  if (printerBrand === 'star') {
    return starDirectSend(printerIp, bytes);
  }

  return sendViaTcp(printerIp, printerPort, bytes);
}

/**
 * Raw TCP delivery for Epson printers (port 9100).
 *
 * react-native-tcp-socket is a native module that requires a custom development
 * build or production build (EAS Build). It is NOT available in Expo Go.
 * We use a dynamic import so Expo Go does not crash at module-load time — the
 * error is surfaced only when the user actually taps Send Test Print.
 */
async function sendViaTcp(printerIp: string, printerPort: number, bytes: Uint8Array): Promise<void> {
  if (Platform.OS === 'web') throw new Error('Opening a cash drawer or sending receipt-printer commands requires the installed Butterfield app on the store network.');
  const port = isNaN(printerPort) || printerPort <= 0 ? 9100 : printerPort;

  let TcpSocket: Awaited<typeof import('react-native-tcp-socket')>['default'];
  try {
    const mod = await import('react-native-tcp-socket');
    TcpSocket = mod?.default ?? (mod as any);
  } catch {
    throw new Error(
      'Direct printer connection requires a custom development build or the production app — ' +
      'Expo Go does not support TCP socket connections to local network printers.',
    );
  }

  if (!TcpSocket?.createConnection || typeof TcpSocket.createConnection !== 'function') {
    throw new Error(
      'Printer connection is unavailable in this build. Please reinstall the latest app build and try again.',
    );
  }

  return new Promise<void>((resolve, reject) => {
    let settled = false;
    let socket: any;

    const done = (err?: Error) => {
      if (settled) return;
      settled = true;
      try { socket?.destroy?.(); } catch {}
      if (err) reject(err);
      else resolve();
    };

    socket = TcpSocket.createConnection(
      { host: printerIp, port, connectTimeout: 8000 },
      () => {
        socket.write(bytes, undefined, (writeErr: Error | null) => {
          if (writeErr) { done(writeErr); return; }
          socket.end();
        });
      },
    );

    socket.on('close', () => done());
    socket.on('error', (err: Error) => done(err));
    socket.on('timeout', () =>
      done(new Error(`Printer timeout: could not reach ${printerIp}:${port}`)),
    );
  });
}
