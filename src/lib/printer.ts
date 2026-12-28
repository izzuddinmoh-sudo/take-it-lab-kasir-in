import type {
  MenuItem,
  OutletSettings,
  PaperWidth,
  PrintStation,
  ThermalTicket,
  Transaction,
  TransactionItem,
} from './types';
import { channelLabel, formatDateTime, formatRupiahPlain } from './format';

function colsForWidth(width: PaperWidth): number {
  return width === '57x40mm' ? 28 : 32;
}

function divider(width: number, char = '-'): string {
  return char.repeat(width);
}

function center(text: string, width: number): string {
  const trimmed = text.slice(0, width);
  const pad = Math.max(0, Math.floor((width - trimmed.length) / 2));
  return ' '.repeat(pad) + trimmed;
}

function rowLR(left: string, right: string, width: number): string {
  const r = right.slice(0, width);
  const maxLeft = Math.max(1, width - r.length - 1);
  const l = left.length > maxLeft ? left.slice(0, maxLeft) : left;
  const spaces = Math.max(1, width - l.length - r.length);
  return l + ' '.repeat(spaces) + r;
}

function wrapText(text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if (!line) {
      line = w.slice(0, width);
    } else if (line.length + 1 + w.length <= width) {
      line += ' ' + w;
    } else {
      lines.push(line);
      line = w.slice(0, width);
    }
  }
  if (line) lines.push(line);
  return lines;
}

function encodeEscPosToRawBT(text: string, doubleHeader = false): string {
  const ESC = '\x1b';
  const GS = '\x1d';
  const init = `${ESC}@`;
  const boldOn = `${ESC}E\x01`;
  const boldOff = `${ESC}E\x00`;
  const sizeDouble = doubleHeader ? `${GS}!\x01` : '';
  const sizeNormal = `${GS}!\x00`;
  const feedCut = `\n\n\n${GS}V\x41\x03`;

  const lines = text.split('\n');
  const body = lines
    .map((line, idx) => {
      if (doubleHeader && idx <= 1) {
        return `${boldOn}${sizeDouble}${line}${sizeNormal}${boldOff}`;
      }
      return line;
    })
    .join('\n');

  const escpos = `${init}${body}${feedCut}`;
  const bytes = new TextEncoder().encode(escpos);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `rawbt:base64,${btoa(binary)}`;
}

function formatModifierSummary(item: TransactionItem): string {
  const m = item.modifiers;
  const parts: string[] = [];
  if (m.size) parts.push(m.size);
  if (m.ice) parts.push(m.ice);
  if (m.sugar) parts.push(m.sugar === 'Normal' ? 'Gula Normal' : m.sugar);
  if (m.note) parts.push(m.note);
  return parts.join(', ');
}

function buildCustomerText(
  tx: Transaction,
  settings: OutletSettings,
  width: number
): string {
  const lines: string[] = [];
  lines.push(center(settings.outletName.toUpperCase(), width));
  if (settings.outletAddress) {
    wrapText(settings.outletAddress, width).forEach((l) => lines.push(center(l, width)));
  }
  if (settings.outletPhone) {
    lines.push(center(settings.outletPhone, width));
  }
  lines.push(divider(width, '='));
  lines.push(rowLR(`No: ${tx.orderNo}`, tx.tableOrQueue || 'Takeaway', width));
  lines.push(rowLR('Channel', channelLabel(tx.channel).toUpperCase(), width));
  lines.push(rowLR('Waktu', formatDateTime(tx.createdAt), width));
  lines.push(rowLR('Kasir', tx.cashierName, width));
  if (tx.staffName && tx.staffName !== tx.cashierName) {
    lines.push(rowLR('Petugas', tx.staffName, width));
  }
  if (tx.status === 'voided') {
    lines.push(center('*** TRANSAKSI VOID ***', width));
  }
  lines.push(divider(width));

  tx.items.forEach((item) => {
    const lineTotal = item.qty * item.sell_price_snapshot;
    lines.push(item.name.slice(0, width));
    const hasPromo =
      item.promo_discount_pct &&
      item.promo_discount_pct > 0 &&
      item.original_price_snapshot &&
      item.original_price_snapshot > item.sell_price_snapshot;

    if (hasPromo && item.original_price_snapshot) {
      lines.push(
        rowLR(
          `  ${item.qty} x ${formatRupiahPlain(item.original_price_snapshot)} (-${item.promo_discount_pct}%)`,
          `Rp ${formatRupiahPlain(item.sell_price_snapshot)}`,
          width
        )
      );
      lines.push(
        rowLR(
          `  Promo ${item.promo_label || ''}`.trim(),
          formatRupiahPlain(lineTotal),
          width
        )
      );
    } else {
      lines.push(
        rowLR(
          `  ${item.qty} x ${formatRupiahPlain(item.sell_price_snapshot)}`,
          formatRupiahPlain(lineTotal),
          width
        )
      );
    }

    const modParts = formatModifierSummary(item);
    if (modParts) {
      wrapText(`  (${modParts})`, width).forEach((m) => lines.push(m));
    }
  });

  lines.push(divider(width));
  lines.push(rowLR('Subtotal', formatRupiahPlain(tx.subtotal), width));
  if (tx.discount > 0) {
    lines.push(rowLR('Diskon', `-${formatRupiahPlain(tx.discount)}`, width));
  }
  if (tx.taxAmount && tx.taxAmount > 0) {
    const labelTax = `${tx.taxName || 'Pajak'} ${tx.taxRatePct || 0}%${tx.taxInclusive ? ' (incl)' : ''}`;
    lines.push(rowLR(labelTax, formatRupiahPlain(tx.taxAmount), width));
  }
  lines.push(rowLR('TOTAL', `Rp ${formatRupiahPlain(tx.total)}`, width));
  lines.push(rowLR(`Bayar (${tx.paymentMethod.toUpperCase()})`, formatRupiahPlain(tx.amountPaid), width));
  lines.push(rowLR('Kembali', formatRupiahPlain(tx.change), width));
  lines.push(divider(width, '='));
  if (settings.receiptFooter) {
    wrapText(settings.receiptFooter, width).forEach((l) => lines.push(center(l, width)));
  }
  return lines.join('\n');
}

interface StationLine {
  name: string;
  qty: number;
  modifiers: TransactionItem['modifiers'];
  fromBundle?: string;
}

function splitItemsByStation(
  tx: Transaction,
  station: 'kitchen' | 'bar',
  allItems?: MenuItem[]
): StationLine[] {
  const itemMap = new Map((allItems || []).map((i) => [i.id, i]));
  const result: StationLine[] = [];

  tx.items.forEach((line) => {
    if (line.stock_type === 'bundle' && line.bundle_deductions?.length) {
      line.bundle_deductions.forEach((bd) => {
        const master = itemMap.get(bd.itemId);
        const childStation =
          master?.station || (bd.stock_type === 'recipe' ? 'bar' : 'kitchen');
        if (childStation === station) {
          result.push({
            name: bd.name,
            qty: bd.qty,
            modifiers: line.modifiers,
            fromBundle: line.name,
          });
        }
      });
    } else if (line.station === station) {
      result.push({
        name: line.name,
        qty: line.qty,
        modifiers: line.modifiers,
      });
    }
  });

  return result;
}

function buildStationTicketText(
  station: 'kitchen' | 'bar',
  tx: Transaction,
  width: number,
  linesToPrint: StationLine[]
): string {
  // STRICT: Dapur & Bar tickets NEVER contain prices, discounts, totals, or payment details.
  const heading = station === 'kitchen' ? 'TIKET DAPUR' : 'TIKET BAR';
  const lines: string[] = [];
  lines.push(center(heading, width));
  const sub =
    tx.channel !== 'offline'
      ? `${channelLabel(tx.channel).toUpperCase()} · ${tx.tableOrQueue || 'Order'}`
      : tx.tableOrQueue || 'Takeaway';
  lines.push(center(sub, width));
  lines.push(divider(width, '='));
  lines.push(rowLR(`Order ${tx.orderNo}`, formatDateTime(tx.createdAt).split(' ').pop() || '', width));
  lines.push(rowLR('Kasir', tx.cashierName, width));
  if (tx.status === 'voided') {
    lines.push(center('*** BATAL / VOID ***', width));
  }
  lines.push(divider(width));

  linesToPrint.forEach((item) => {
    lines.push(`${item.qty}x ${item.name.slice(0, Math.max(8, width - 4))}`);
    if (item.fromBundle) {
      wrapText(`   [${item.fromBundle}]`, width).forEach((b) => lines.push(b));
    }
    if (station === 'bar') {
      const m = item.modifiers;
      const spec: string[] = [];
      if (m.size) spec.push(`Ukuran: ${m.size}`);
      if (m.ice) spec.push(`Es: ${m.ice}`);
      if (m.sugar) spec.push(`Gula: ${m.sugar}`);
      if (spec.length > 0) {
        wrapText(`   ${spec.join(' | ')}`, width).forEach((s) => lines.push(s));
      }
      if (m.note) {
        wrapText(`   Catatan: ${m.note}`, width).forEach((n) => lines.push(n));
      }
    } else {
      const m = item.modifiers;
      if (m.size) lines.push(`   Porsi/Ukuran: ${m.size}`);
      if (m.note) {
        wrapText(`   Catatan: ${m.note}`, width).forEach((n) => lines.push(n));
      }
    }
    lines.push('');
  });

  lines.push(divider(width));
  lines.push(center(`Total Item: ${linesToPrint.reduce((acc, i) => acc + i.qty, 0)}`, width));
  return lines.join('\n');
}

export function buildAllStationTickets(
  tx: Transaction,
  settings: OutletSettings,
  paperWidthOverride?: PaperWidth,
  allItems?: MenuItem[]
): ThermalTicket[] {
  const cfg = settings.printers || {
    customer: { enabled: true, paperWidth: settings.defaultPaperWidth, method: 'rawbt' as const },
    kitchen: { enabled: true, paperWidth: settings.defaultPaperWidth, method: 'rawbt' as const },
    bar: { enabled: true, paperWidth: settings.defaultPaperWidth, method: 'rawbt' as const },
  };

  const cWidth = paperWidthOverride || cfg.customer.paperWidth || settings.defaultPaperWidth;
  const kWidth = paperWidthOverride || cfg.kitchen.paperWidth || settings.defaultPaperWidth;
  const bWidth = paperWidthOverride || cfg.bar.paperWidth || settings.defaultPaperWidth;

  const customerText = cfg.customer.enabled
    ? buildCustomerText(tx, settings, colsForWidth(cWidth))
    : '';
  const customerTicket: ThermalTicket = {
    station: 'customer',
    label: 'Customer',
    enabled: cfg.customer.enabled,
    paperWidth: cWidth,
    method: cfg.customer.method,
    text: customerText,
    rawbtUrl: customerText ? encodeEscPosToRawBT(customerText, false) : '',
    skipped: !cfg.customer.enabled,
    itemCount: tx.items.reduce((acc, i) => acc + i.qty, 0),
  };

  const kitchenLines = splitItemsByStation(tx, 'kitchen', allItems);
  const kitchenActive = cfg.kitchen.enabled && kitchenLines.length > 0;
  const kitchenText = kitchenActive
    ? buildStationTicketText('kitchen', tx, colsForWidth(kWidth), kitchenLines)
    : '';
  const kitchenTicket: ThermalTicket = {
    station: 'kitchen',
    label: 'Dapur',
    enabled: cfg.kitchen.enabled,
    paperWidth: kWidth,
    method: cfg.kitchen.method,
    text: kitchenText,
    rawbtUrl: kitchenText ? encodeEscPosToRawBT(kitchenText, true) : '',
    skipped: !kitchenActive,
    itemCount: kitchenLines.reduce((acc, i) => acc + i.qty, 0),
  };

  const barLines = splitItemsByStation(tx, 'bar', allItems);
  const barActive = cfg.bar.enabled && barLines.length > 0;
  const barText = barActive
    ? buildStationTicketText('bar', tx, colsForWidth(bWidth), barLines)
    : '';
  const barTicket: ThermalTicket = {
    station: 'bar',
    label: 'Bar',
    enabled: cfg.bar.enabled,
    paperWidth: bWidth,
    method: cfg.bar.method,
    text: barText,
    rawbtUrl: barText ? encodeEscPosToRawBT(barText, true) : '',
    skipped: !barActive,
    itemCount: barLines.reduce((acc, i) => acc + i.qty, 0),
  };

  return [customerTicket, kitchenTicket, barTicket];
}

export function stationLabel(station: PrintStation): string {
  switch (station) {
    case 'customer':
      return 'Kasir / Customer';
    case 'kitchen':
      return 'Dapur';
    case 'bar':
      return 'Bar';
  }
}

export function buildTestTicket(
  station: PrintStation,
  settings: OutletSettings
): ThermalTicket {
  const cfg = settings.printers[station];
  const width = colsForWidth(cfg.paperWidth || settings.defaultPaperWidth);
  const title = stationLabel(station).toUpperCase();
  const lines = [
    center(settings.outletName.toUpperCase(), width),
    center(`TEST PRINT · ${title}`, width),
    divider(width, '='),
    rowLR('Status', cfg.enabled ? 'AKTIF' : 'NONAKTIF', width),
    rowLR('Kertas', cfg.paperWidth, width),
    rowLR('Metode', cfg.method === 'rawbt' ? 'RawBT' : 'Browser', width),
    rowLR('Waktu', formatDateTime(new Date().toISOString()), width),
    divider(width),
    center(
      station === 'customer'
        ? 'Format harga & pajak siap.'
        : 'Format tiket TANPA HARGA siap.',
      width
    ),
    divider(width, '='),
  ];
  const text = lines.join('\n');
  return {
    station,
    label: stationLabel(station),
    enabled: cfg.enabled,
    paperWidth: cfg.paperWidth,
    method: cfg.method,
    text,
    rawbtUrl: encodeEscPosToRawBT(text, station !== 'customer'),
    skipped: false,
    itemCount: 1,
  };
}
