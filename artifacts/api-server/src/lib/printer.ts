import * as net from 'net';

// ── ESC/POS command constants ─────────────────────────────────────────────────
const ESC = 0x1b;
const GS  = 0x1d;
const LF  = 0x0a;

const CMD_INIT        = Buffer.from([ESC, 0x40]);
const CMD_ALIGN_LEFT  = Buffer.from([ESC, 0x61, 0x00]);
const CMD_ALIGN_CTR   = Buffer.from([ESC, 0x61, 0x01]);
const CMD_BOLD_ON     = Buffer.from([ESC, 0x45, 0x01]);
const CMD_BOLD_OFF    = Buffer.from([ESC, 0x45, 0x00]);
const CMD_DBL_SIZE    = Buffer.from([ESC, 0x21, 0x30]);
const CMD_NORMAL_SIZE = Buffer.from([ESC, 0x21, 0x00]);
// ESC d 3 — Star MCP30 / mC-Print3 explicit print-and-feed (3 lines).
// This reliably positions the paper past the cutter blade before GS V 0 fires.
// Plain LF bytes (0x0A) do not advance Star paper the same way, so the auto-cutter
// does not engage when only lf(3) is used on Star hardware.
const CMD_STAR_FEED   = Buffer.from([ESC, 0x64, 0x03]);
// GS V 0 — universal ESC/POS full cut; works on both Epson and Star MCP30.
// Star must be preceded by CMD_STAR_FEED (ESC d 3); Epson uses plain lf(3).
const CMD_EPSON_CUT   = Buffer.from([GS,  0x56, 0x00]);

const COL = 42; // chars per line on 80mm paper

// ── Helpers ──────────────────────────────────────────────────────────────────
function lf(n = 1): Buffer {
  return Buffer.from(new Array(n).fill(LF));
}

function row(text: string): Buffer {
  return Buffer.from(text.slice(0, COL) + '\n', 'utf-8');
}

function centred(text: string): Buffer {
  const pad = Math.max(0, Math.floor((COL - text.length) / 2));
  return Buffer.from(' '.repeat(pad) + text + '\n', 'utf-8');
}

function divider(char = '-'): Buffer {
  return Buffer.from(char.repeat(COL) + '\n', 'utf-8');
}

function twoCol(left: string, right: string): Buffer {
  const gap   = Math.max(1, COL - left.length - right.length);
  const line  = left + ' '.repeat(gap) + right;
  return Buffer.from(line.slice(0, COL) + '\n', 'utf-8');
}

function formatAUD(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function formatPaymentMethodLabel(method?: string | null): string {
  const m = String(method ?? '').toLowerCase();
  if (m === 'cash') return 'Cash';
  if (m === 'eftpos' || m === 'card') return 'EFTPOS';
  if (m === 'other') return 'Other';
  if (m === 'split') return 'Split Payment';
  if (!m) return 'In-Store';
  return m.charAt(0).toUpperCase() + m.slice(1);
}

// ── Receipt builder ───────────────────────────────────────────────────────────
export interface PrintItem {
  name:          string;
  quantity:      number;
  unitPriceCents: number;
  variantName?:  string;
  options?:      string[];
  notes?:        string;
}

export interface PrintJob {
  orderId:             string;
  orderNumber?:        string;
  customerName:        string;
  type:                'pickup' | 'delivery';
  items:               PrintItem[];
  totalCents:          number;
  discountCents?:      number;
  surchargeCents?:     number;
  loyaltyPointsEarned?: number;
  notes?:              string;
  scheduledFor?:       Date | null;
  printerBrand?:       'epson' | 'star';
  jobType?:            'receipt' | 'tax_invoice';
  paymentMethod?:      string;
  splitPayments?:      Array<{ method: string; amountCents: number }> | null;
  customerEmail?:      string;
  autoDrawer?:         boolean;
  drawerPin?:          0 | 1;
  invoiceBusinessName?:  string;
  invoiceBusinessLine1?: string;
  invoiceBusinessLine2?: string;
  invoiceAbn?:           string;
  invoiceWebsite?:       string;
  invoiceNumber?:        string;
}

export interface RegisterSummaryPrintJob {
  title?: string;
  lines?: string[];
  printerBrand?: 'epson' | 'star';
}

export interface LinklyReceiptPrintJob {
  title?: string;
  lines?: string[];
  printerBrand?: 'epson' | 'star';
}

// ── Cash drawer pulse ─────────────────────────────────────────────────────────
// ESC p — standard ESC/POS cash drawer kick command (Epson / queued).
// Works when embedded inside a receipt job (buffer flush fires it).
// For standalone open_drawer sends on Epson, this is also fine because Epson
// flushes on socket close. For Star, we pair it with a real-time pulse below.
// pin 0 → drawer 1 (0x00), pin 1 → drawer 2 (0x01).
// on_time=25ms (×2ms units=0x19), off_time=250ms (×2ms units=0xFA).
export function buildOpenDrawerBytes(pin: 0 | 1 = 0): Buffer {
  return Buffer.from([0x1b, 0x70, pin === 1 ? 0x01 : 0x00, 0x19, 0xfa]);
}

// Star MCP30 / mC-Print3 — DLE DC4 real-time cash drawer pulse.
// DLE DC4 (0x10 0x14 0x01 [pin] 0x02) is processed immediately out-of-band
// by the Star firmware regardless of buffer state, so it is correct for both
// standalone open_drawer sends and when embedded mid-receipt buffer.
// Do NOT prefix with ESC p — the Star printer does not understand ESC p and
// renders the 0x70 byte as a triangle glyph (CP437), disrupting the DLE DC4
// bytes that follow and preventing the drawer from opening.
// pin 0 → drawer 1, pin 1 → drawer 2.
export function buildStarOpenDrawerBytes(pin: 0 | 1 = 0): Buffer {
  return Buffer.from([0x10, 0x14, 0x01, pin === 1 ? 0x01 : 0x00, 0x02]);
}

export function buildReceiptBytes(job: PrintJob): Buffer {
  // Resolve brand early — needed both at the top (init) and at the bottom (cut).
  const isStar = job.printerBrand === 'star';

  const now = new Date();
  const dateStr = now.toLocaleDateString('en-AU', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    timeZone: 'Australia/Sydney',
  });
  const timeStr = now.toLocaleTimeString('en-AU', {
    hour: 'numeric', minute: '2-digit', hour12: true,
    timeZone: 'Australia/Sydney',
  });
  const shortId = job.orderNumber ?? job.orderId.slice(0, 8).toUpperCase();

  const parts: Buffer[] = [
    // Star MCP30: skip ESC @ (0x1B 0x40) and the opening line feed entirely.
    // The printer does not recognise CMD_INIT in ESC/POS mode and prints the
    // 0x40 byte literally as "@"; the lf(1) after it creates the blank head.
    ...(isStar ? [] : [CMD_INIT, lf(1)]),

    // ── Header ───────────────────────────────────────────────────────────────
    CMD_ALIGN_CTR,
    CMD_BOLD_ON,
    Buffer.from('BUTTERFIELD COOKIES\n', 'utf-8'),
    CMD_BOLD_OFF,
    Buffer.from('Merrylands, NSW\n', 'utf-8'),
    divider('='),

    // ── Order type banner ─────────────────────────────────────────────────────
    CMD_BOLD_ON,
    centred(`*** ${job.type === 'delivery' ? 'DELIVERY' : 'PICKUP'} ***`),
    CMD_BOLD_OFF,
    lf(1),

    // ── Order meta ────────────────────────────────────────────────────────────
    CMD_ALIGN_LEFT,
    row(`Order:    #${shortId}`),
    row(`Date:     ${dateStr}`),
    row(`Time:     ${timeStr}`),
    row(`Customer: ${job.customerName}`),
  ];

  if (job.scheduledFor) {
    const sch = new Date(job.scheduledFor).toLocaleString('en-AU', {
      weekday: 'short', day: 'numeric', month: 'short',
      hour: 'numeric', minute: '2-digit', hour12: true,
      timeZone: 'Australia/Sydney',
    });
    parts.push(row(`Ready:    ${sch}`));
  }

  if (job.notes?.trim()) {
    parts.push(row(`Notes:    ${job.notes.trim()}`));
  }

  parts.push(divider());

  // ── Items ─────────────────────────────────────────────────────────────────
  for (const item of job.items) {
    const qty       = `${item.quantity}x `;
    const price     = formatAUD(item.unitPriceCents * item.quantity);
    const maxName   = COL - qty.length - price.length - 1;
    const itemName  = item.variantName
      ? `${item.name} (${item.variantName})`
      : item.name;
    const safeName  = itemName.slice(0, maxName).padEnd(maxName, ' ');
    parts.push(Buffer.from(`${qty}${safeName} ${price}\n`, 'utf-8'));
    // Print each selected option indented below the item line
    if (item.options && item.options.length > 0) {
      for (const opt of item.options) {
        parts.push(Buffer.from(`   + ${opt.slice(0, COL - 5)}\n`, 'utf-8'));
      }
    }
    // Print per-item special instructions / notes
    if (item.notes?.trim()) {
      parts.push(Buffer.from(`   * ${item.notes.trim().slice(0, COL - 5)}\n`, 'utf-8'));
    }
  }

  parts.push(divider());

  // ── Totals ────────────────────────────────────────────────────────────────
  if (job.discountCents && job.discountCents > 0) {
    const subtotal = job.totalCents + job.discountCents;
    parts.push(twoCol('Subtotal', formatAUD(subtotal)));
    parts.push(twoCol('Discount', `-${formatAUD(job.discountCents)}`));
    parts.push(divider());
  }

  parts.push(
    CMD_BOLD_ON,
    twoCol('TOTAL', formatAUD(job.totalCents)),
    CMD_BOLD_OFF,
  );

  if (job.paymentMethod || (job.splitPayments && job.splitPayments.length > 0)) {
    const isSplit = job.paymentMethod === 'split' || (Array.isArray(job.splitPayments) && job.splitPayments.length > 1);
    parts.push(twoCol('Payment', formatPaymentMethodLabel(isSplit ? 'split' : job.paymentMethod)));
    if (Array.isArray(job.splitPayments) && job.splitPayments.length > 0) {
      for (const sp of job.splitPayments) {
        if (sp && Number(sp.amountCents) > 0) {
          parts.push(twoCol(`  ${formatPaymentMethodLabel(sp.method)}`, formatAUD(Number(sp.amountCents))));
        }
      }
    }
  }

  if (job.loyaltyPointsEarned && job.loyaltyPointsEarned > 0) {
    parts.push(
      lf(1),
      twoCol('Points earned', `+${job.loyaltyPointsEarned} pts`),
    );
  }

  // ── Footer ────────────────────────────────────────────────────────────────
  parts.push(
    lf(1),
    CMD_ALIGN_CTR,
    divider('='),
    CMD_BOLD_ON,
    Buffer.from('Thank you for your order!\n', 'utf-8'),
    CMD_BOLD_OFF,
    Buffer.from('butterfieldcookies.com.au\n', 'utf-8'),
    divider('='),
    // Star MCP30: ESC d 3 (CMD_STAR_FEED) explicitly feeds 3 lines, reliably
    // positioning the paper past the cutter blade before GS V 0 fires.
    // Epson: plain lf(3) LF bytes are sufficient for paper advance before the cut.
    // Cash drawer pulse is embedded BEFORE the cut — one TCP write.
    // Star uses DLE DC4 (0x10 0x14 0x01) — not ESC p (Epson-only).
    isStar ? CMD_STAR_FEED : lf(3),
    ...(job.autoDrawer ? [isStar ? buildStarOpenDrawerBytes(job.drawerPin ?? 0) : buildOpenDrawerBytes(job.drawerPin ?? 0)] : []),
    CMD_EPSON_CUT,  // GS V 0 (0x1D 0x56 0x00) — works on both Epson and Star MCP30
  );

  return Buffer.concat(parts);
}

// ── Tax Invoice builder ───────────────────────────────────────────────────────
// Produces a GST-compliant "TAX INVOICE" for Australian businesses.
// All prices are GST-inclusive; GST component = total / 11.
// Business identity fields are read from the job (fetched from store_settings);
// hardcoded defaults are used only when fields are absent.
export function buildTaxInvoiceBytes(job: PrintJob): Buffer {
  const isStar = job.printerBrand === 'star';
  const now = new Date();
  const dateStr = now.toLocaleDateString('en-AU', {
    day: 'numeric', month: 'long', year: 'numeric',
    timeZone: 'Australia/Sydney',
  });
  const timeStr = now.toLocaleTimeString('en-AU', {
    hour: 'numeric', minute: '2-digit', hour12: true,
    timeZone: 'Australia/Sydney',
  });

  const businessName  = job.invoiceBusinessName  ?? 'BUTTERFIELD COOKIES PTY LTD';
  const businessLine1 = job.invoiceBusinessLine1 ?? 'Shop 3/2 Main Lane';
  const businessLine2 = job.invoiceBusinessLine2 ?? 'Merrylands NSW 2160';
  const businessAbn   = job.invoiceAbn           ?? '24 680 761 166';
  const businessWeb   = job.invoiceWebsite       ?? 'butterfieldcookies.com.au';

  const discountCents  = job.discountCents  ?? 0;
  const surchargeCents = job.surchargeCents ?? 0;
  // subtotal before surcharge but after discount = totalCents - surchargeCents
  const afterDiscountCents = job.totalCents - surchargeCents;
  const subtotalCents  = afterDiscountCents + discountCents;
  const gstCents       = Math.round(job.totalCents / 11);

  const isSplit = job.paymentMethod === 'split' || (Array.isArray(job.splitPayments) && job.splitPayments.length > 1);
  const payLabel = formatPaymentMethodLabel(isSplit ? 'split' : job.paymentMethod);

  const parts: Buffer[] = [
    ...(isStar ? [] : [CMD_INIT, lf(1)]),
    CMD_ALIGN_CTR,
    CMD_BOLD_ON,
    CMD_DBL_SIZE,
    Buffer.from('TAX INVOICE\n', 'utf-8'),
    CMD_NORMAL_SIZE,
    CMD_BOLD_OFF,
    lf(1),
    Buffer.from(`${businessName}\n`, 'utf-8'),
    ...(businessLine1 ? [Buffer.from(`${businessLine1}\n`, 'utf-8')] : []),
    ...(businessLine2 ? [Buffer.from(`${businessLine2}\n`, 'utf-8')] : []),
    Buffer.from(`ABN: ${businessAbn}\n`, 'utf-8'),
    ...(businessWeb ? [Buffer.from(`${businessWeb}\n`, 'utf-8')] : []),
    divider('='),
    CMD_ALIGN_LEFT,
    twoCol('Invoice #', job.invoiceNumber ?? job.orderId.slice(0, 8).toUpperCase()),
    twoCol('Date', dateStr),
    twoCol('Time', timeStr),
    twoCol('Customer', job.customerName),
  ];

  if (job.customerEmail) parts.push(row(`Email: ${job.customerEmail}`));

  parts.push(twoCol('Payment', payLabel));
  if (Array.isArray(job.splitPayments) && job.splitPayments.length > 0) {
    for (const sp of job.splitPayments) {
      if (sp && Number(sp.amountCents) > 0) {
        parts.push(twoCol(`  ${formatPaymentMethodLabel(sp.method)}`, formatAUD(Number(sp.amountCents))));
      }
    }
  }
  parts.push(
    divider(),
    CMD_BOLD_ON,
    twoCol('ITEM', 'AMOUNT'),
    CMD_BOLD_OFF,
    divider(),
  );

  for (const item of job.items) {
    const qty      = `${item.quantity}x `;
    const price    = formatAUD(item.unitPriceCents * item.quantity);
    const maxName  = COL - qty.length - price.length - 1;
    const itemName = item.variantName ? `${item.name} (${item.variantName})` : item.name;
    const safeName = itemName.slice(0, maxName).padEnd(maxName, ' ');
    parts.push(Buffer.from(`${qty}${safeName} ${price}\n`, 'utf-8'));
    if (item.options && item.options.length > 0) {
      for (const opt of item.options)
        parts.push(Buffer.from(`   + ${opt.slice(0, COL - 5)}\n`, 'utf-8'));
    }
    if (item.notes?.trim()) {
      parts.push(Buffer.from(`   * ${item.notes.trim().slice(0, COL - 5)}\n`, 'utf-8'));
    }
  }

  parts.push(divider());

  if (discountCents > 0) {
    parts.push(twoCol('Subtotal', formatAUD(subtotalCents)));
    parts.push(twoCol('Discount', `-${formatAUD(discountCents)}`));
  }
  if (surchargeCents > 0) {
    if (!discountCents) parts.push(twoCol('Subtotal', formatAUD(afterDiscountCents)));
    parts.push(twoCol('Surcharge', `+${formatAUD(surchargeCents)}`));
  }

  parts.push(
    divider(),
    CMD_BOLD_ON,
    twoCol('TOTAL (incl. GST)', formatAUD(job.totalCents)),
    CMD_BOLD_OFF,
    twoCol('GST included (10%)', formatAUD(gstCents)),
    divider(),
  );

  if (job.loyaltyPointsEarned && job.loyaltyPointsEarned > 0) {
    parts.push(twoCol('Loyalty points earned', `+${job.loyaltyPointsEarned} pts`));
  }

  parts.push(
    lf(1),
    CMD_ALIGN_CTR,
    Buffer.from('Thank you for your purchase!\n', 'utf-8'),
    Buffer.from('Please retain for your records.\n', 'utf-8'),
    divider('='),
    // Tax invoice is a paper copy only — no cash drawer kick.
    // Star MCP30: ESC d 3 (CMD_STAR_FEED) before GS V 0; Epson: plain lf(3).
    isStar ? CMD_STAR_FEED : lf(3),
    CMD_EPSON_CUT,  // GS V 0 — works on both brands
  );

  return Buffer.concat(parts);
}

export function buildRegisterSummaryBytes(job: RegisterSummaryPrintJob): Buffer {
  const isStar = job.printerBrand === 'star';
  const lines = Array.isArray(job.lines) ? job.lines.filter((line) => typeof line === 'string') : [];
  const title = (job.title?.trim() || 'DAILY REGISTER SUMMARY').slice(0, COL);

  const parts: Buffer[] = [
    ...(isStar ? [] : [CMD_INIT, lf(1)]),
    CMD_ALIGN_CTR,
    CMD_BOLD_ON,
    CMD_DBL_SIZE,
    Buffer.from(`${title}\n`, 'utf-8'),
    CMD_NORMAL_SIZE,
    CMD_BOLD_OFF,
    divider('='),
    CMD_ALIGN_LEFT,
  ];

  for (const line of lines) {
    const normalized = line.replace(/\s+/g, ' ').trim();
    if (!normalized) {
      parts.push(lf(1));
      continue;
    }
    if (normalized === '---') {
      parts.push(divider());
      continue;
    }
    if (normalized === '===') {
      parts.push(divider('='));
      continue;
    }
    if (normalized.includes('\t')) {
      const [left, right] = normalized.split('\t');
      parts.push(twoCol(left.trim(), (right ?? '').trim()));
      continue;
    }
    parts.push(row(normalized));
  }

  parts.push(
    divider('='),
    CMD_ALIGN_CTR,
    Buffer.from('Butterfield POS\n', 'utf-8'),
    // Star MCP30: ESC d 3 (CMD_STAR_FEED) before GS V 0; Epson: plain lf(3).
    isStar ? CMD_STAR_FEED : lf(3),
    CMD_EPSON_CUT,  // GS V 0 — works on both brands
  );

  return Buffer.concat(parts);
}

export function buildLinklyReceiptBytes(job: LinklyReceiptPrintJob): Buffer {
  const isStar = job.printerBrand === 'star';
  const lines = Array.isArray(job.lines) ? job.lines.map((line) => String(line ?? '')) : [];
  const title = (job.title?.trim() || 'LINKLY RECEIPT').slice(0, COL);

  const parts: Buffer[] = [
    ...(isStar ? [] : [CMD_INIT, lf(1)]),
    CMD_ALIGN_CTR,
    CMD_BOLD_ON,
    Buffer.from(`${title}\n`, 'utf-8'),
    CMD_BOLD_OFF,
    divider('='),
    CMD_ALIGN_LEFT,
  ];

  for (const line of lines) {
    if (!line.trim()) {
      parts.push(lf(1));
      continue;
    }
    const chunks = line.match(new RegExp(`.{1,${COL}}`, 'g')) ?? [''];
    for (const chunk of chunks) {
      parts.push(Buffer.from(`${chunk}\n`, 'utf-8'));
    }
  }

  parts.push(
    divider('='),
    CMD_ALIGN_CTR,
    Buffer.from('Butterfield POS\n', 'utf-8'),
    // Star MCP30: ESC d 3 (CMD_STAR_FEED) before GS V 0; Epson: plain lf(3).
    isStar ? CMD_STAR_FEED : lf(3),
    CMD_EPSON_CUT,  // GS V 0 — works on both brands
  );

  return Buffer.concat(parts);
}

// ── TCP send ─────────────────────────────────────────────────────────────────
export function printReceipt(
  job:         PrintJob,
  printerIp:   string,
  printerPort  = 9100,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!printerIp?.trim()) {
      reject(new Error('No printer IP configured'));
      return;
    }

    const receipt = buildReceiptBytes(job);
    const socket  = new net.Socket();
    let done      = false;

    const finish = (err?: Error) => {
      if (done) return;
      done = true;
      // Destroy only if not already closed — do NOT call destroy() before the
      // socket has fully flushed, or the cut command bytes at the end of the
      // receipt buffer will be dropped mid-stream.
      try { socket.destroy(); } catch {}
      if (err) reject(err); else resolve();
    };

    const timer = setTimeout(
      () => finish(new Error(`Printer timeout: could not reach ${printerIp}:${printerPort}`)),
      8000,
    );

    socket.connect(printerPort, printerIp, () => {
      socket.write(receipt, (writeErr) => {
        clearTimeout(timer);
        if (writeErr) { finish(writeErr); return; }
        // Graceful half-close: signals end-of-data to the printer and waits
        // for the OS to flush the send buffer before tearing down the socket.
        // This is critical — destroy() here would abort before the cut command
        // bytes are transmitted.
        socket.end();
      });
    });

    // Resolve once the printer closes its end (receipt fully processed).
    socket.on('close', () => finish());

    socket.on('error', (err) => {
      clearTimeout(timer);
      finish(err);
    });
  });
}
