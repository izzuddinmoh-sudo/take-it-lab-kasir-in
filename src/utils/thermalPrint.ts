import type {
  MenuItem,
  Pelanggan,
  PengaturanWarkop,
  Pesanan,
  ThermalPaperWidth,
} from '../types/warkop';
import {
  formatJam,
  formatPhoneDisplay,
  formatRupiah,
  formatTanggalSingkat,
  getActiveCycleNumber,
  getOrderServingLabel,
  getSafeExternalUrl,
  isMenuPromoActive,
} from './loyalty';

export const PAPER_LINE_CHARS: Record<ThermalPaperWidth, number> = {
  '58mm': 32,
  '80mm': 48,
};

export interface ReceiptItemLine {
  namaMenu: string;
  jumlah: number;
  hargaSatuan: number;
  hargaNormal?: number;
  subtotal: number;
  catatan: string;
}

export interface ReceiptData {
  namaWarkop: string;
  tagline: string;
  alamat: string;
  whatsappDisplay: string;
  jamOperasional: string;
  instagramHandle: string;
  tiktokHandle: string;
  kodePesanan: string;
  tanggalJam: string;
  namaPelanggan: string;
  tipePesananLabel: string;
  alamatPengiriman: string;
  items: ReceiptItemLine[];
  catatanUmum: string;
  subtotalProduk: number;
  ongkir: number;
  totalBayar: number;
  metodeBayarLabel: string;
  statusBayarLabel: string;
  showStampInfo: boolean;
  stampSummaryText: string;
  stampProgressText: string;
}

function extractSocialHandle(url: string | undefined, fallback: string): string {
  const safe = getSafeExternalUrl(url);
  if (!safe) return fallback;
  try {
    const parsed = new URL(safe);
    const segment = parsed.pathname
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean)[0];
    if (!segment) return fallback;
    return segment.startsWith('@') ? segment : `@${segment}`;
  } catch {
    return fallback;
  }
}

export function resolveReceiptAddress(pengaturan: PengaturanWarkop): string {
  const addr = (pengaturan.alamatSingkat || '').trim();
  if (addr) return addr;
  return getSafeExternalUrl(pengaturan.linkMaps) || '';
}

export function formatReceiptHours(jamBuka: string | undefined): string {
  const raw = (jamBuka || '').trim();
  if (!raw) return 'Sen–Jum 10.00–22.00 | Weekend 10.00–23.00';
  const parts = raw
    .split(/\s*(?:·|;|\n)\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 2) {
    return parts
      .map((p) =>
        p
          .replace(/^senin\s*[–-]\s*jumat/i, 'Sen–Jum')
          .replace(/^sabtu\s*[–-]\s*minggu/i, 'Weekend')
      )
      .join(' | ');
  }
  return raw;
}

export function buildReceiptData(
  order: Pesanan,
  pengaturan: PengaturanWarkop,
  customer?: Pelanggan | null,
  menuList: MenuItem[] = []
): ReceiptData {
  const menuById = new Map(menuList.map((m) => [m.id, m]));
  const items: ReceiptItemLine[] = order.items.map((it) => {
    const matched = menuById.get(it.menuId);
    const normalFromCatalog =
      matched && isMenuPromoActive(matched) && matched.harga > it.hargaSatuan
        ? matched.harga
        : matched && matched.harga > it.hargaSatuan
        ? matched.harga
        : undefined;
    return {
      namaMenu: it.namaMenu,
      jumlah: it.jumlah,
      hargaSatuan: it.hargaSatuan,
      hargaNormal: normalFromCatalog,
      subtotal: it.hargaSatuan * it.jumlah,
      catatan: (it.catatan || '').trim(),
    };
  });

  const subtotalProduk = items.reduce((sum, it) => sum + it.subtotal, 0);
  const ongkir = Math.max(0, order.ongkir ?? 0);
  const totalBayar =
    order.totalBayar > 0 ? order.totalBayar : subtotalProduk + ongkir;
  const minOrderForStamp = Math.max(0, pengaturan.minOrderForStamp ?? 50000);
  const isKurir = order.tipe === 'bungkus' && order.tipePengantaran === 'kurir';
  const metodeBayarLabel =
    order.metodePembayaran === 'qris' ? 'QRIS' : 'Bayar di Kasir';
  const statusBayarLabel =
    order.status === 'selesai'
      ? 'LUNAS'
      : order.status === 'dibatalkan'
      ? 'DIBATALKAN'
      : 'MENUNGGU PEMBAYARAN';

  const eligibleByAmount = minOrderForStamp > 0 ? subtotalProduk >= minOrderForStamp : true;
  const showStampInfo = order.stampDiberikan || (order.status !== 'dibatalkan' && eligibleByAmount);

  let stampSummaryText = '';
  if (order.stampDiberikan) {
    stampSummaryText = order.stampOverrideOwner
      ? '+1 Stamp tercatat (Override Owner)'
      : '+1 Stamp tercatat';
  } else if (eligibleByAmount && order.status === 'menunggu') {
    stampSummaryText = 'Memenuhi syarat +1 Stamp (maks. 1x/hari)';
  } else if (eligibleByAmount) {
    stampSummaryText = 'Transaksi memenuhi min. stamp (maks. 1x/hari)';
  }

  let stampProgressText = '';
  if (customer) {
    const cycle = getActiveCycleNumber(customer);
    stampProgressText = `Progres: ${customer.stampSaatIni}/${pengaturan.targetStamp} Stamp (Siklus #${cycle})`;
  }

  return {
    namaWarkop: pengaturan.namaWarkop.trim() || 'TAKE IT LAB',
    tagline: (pengaturan.tagline || '').trim() || 'Cafe & Space',
    alamat: resolveReceiptAddress(pengaturan),
    whatsappDisplay: formatPhoneDisplay(pengaturan.nomorWhatsApp || '081553725589'),
    jamOperasional: formatReceiptHours(pengaturan.jamBuka),
    instagramHandle: extractSocialHandle(pengaturan.linkInstagram, '@takeitlab'),
    tiktokHandle: extractSocialHandle(pengaturan.linkTiktok, '@takeitlabpamekasan'),
    kodePesanan: order.kodePesanan,
    tanggalJam: `${formatTanggalSingkat(order.dibuatPada)}, ${formatJam(order.dibuatPada)}`,
    namaPelanggan: order.namaPelanggan.trim() || 'Pelanggan',
    tipePesananLabel: isKurir
      ? 'Kurir TAKE IT LAB'
      : getOrderServingLabel(order),
    alamatPengiriman: isKurir ? (order.alamatPengiriman || '').trim() : '',
    items,
    catatanUmum: (order.catatanUmum || '').trim(),
    subtotalProduk,
    ongkir,
    totalBayar,
    metodeBayarLabel,
    statusBayarLabel,
    showStampInfo,
    stampSummaryText,
    stampProgressText,
  };
}

function toAsciiSafe(input: string): string {
  return input
    .replace(/[–—]/g, '-')
    .replace(/×/g, 'x')
    .replace(/·/g, '|')
    .replace(/©/g, '(c)')
    .replace(/[^\x20-\x7E]/g, '');
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = toAsciiSafe(text).trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      if (word.length <= maxChars) {
        current = word;
      } else {
        for (let i = 0; i < word.length; i += maxChars) {
          lines.push(word.slice(i, i + maxChars));
        }
      }
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      if (word.length <= maxChars) {
        current = word;
      } else {
        for (let i = 0; i < word.length; i += maxChars) {
          const part = word.slice(i, i + maxChars);
          if (i + maxChars >= word.length) current = part;
          else lines.push(part);
        }
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatTwoColumn(left: string, right: string, maxChars: number): string {
  const l = toAsciiSafe(left);
  const r = toAsciiSafe(right);
  const minGap = 1;
  if (l.length + r.length + minGap <= maxChars) {
    return `${l}${' '.repeat(maxChars - l.length - r.length)}${r}`;
  }
  const allowedLeft = Math.max(4, maxChars - r.length - minGap);
  return `${l.slice(0, allowedLeft)}${' '.repeat(minGap)}${r}`;
}

export function formatRpPlain(amount: number): string {
  return formatRupiah(amount).replace(/\u00a0/g, ' ');
}

export function buildEscPosBytes(
  receipt: ReceiptData,
  paperWidth: ThermalPaperWidth
): Uint8Array {
  const cols = PAPER_LINE_CHARS[paperWidth];
  const divider = '-'.repeat(cols);
  const encoder = new TextEncoder();
  const chunks: number[] = [];

  const pushBytes = (...bytes: number[]) => {
    for (const b of bytes) chunks.push(b);
  };
  const pushText = (text: string) => {
    const encoded = encoder.encode(`${toAsciiSafe(text)}\n`);
    for (const b of encoded) chunks.push(b);
  };
  const align = (mode: 0 | 1 | 2) => pushBytes(0x1b, 0x61, mode);
  const bold = (on: boolean) => pushBytes(0x1b, 0x45, on ? 1 : 0);
  const doubleSize = (mode: 0x00 | 0x10 | 0x11) => pushBytes(0x1d, 0x21, mode);

  // ESC @ (init printer)
  pushBytes(0x1b, 0x40);

  // Header
  align(1);
  bold(true);
  doubleSize(0x11);
  pushText(receipt.namaWarkop.toUpperCase());
  doubleSize(0x00);
  bold(false);
  pushText(receipt.tagline);
  if (receipt.alamat) {
    for (const line of wrapText(receipt.alamat, cols)) pushText(line);
  }
  pushText(`WA: ${receipt.whatsappDisplay}`);
  for (const line of wrapText(receipt.jamOperasional, cols)) pushText(line);

  align(0);
  pushText(divider);

  // Info Transaksi
  pushText(formatTwoColumn('No. Order', receipt.kodePesanan, cols));
  pushText(formatTwoColumn('Waktu', receipt.tanggalJam, cols));
  for (const line of wrapText(`Pelanggan: ${receipt.namaPelanggan}`, cols)) {
    pushText(line);
  }
  for (const line of wrapText(`Tipe: ${receipt.tipePesananLabel}`, cols)) {
    pushText(line);
  }
  if (receipt.alamatPengiriman) {
    for (const line of wrapText(`Alamat: ${receipt.alamatPengiriman}`, cols)) {
      pushText(line);
    }
  }

  pushText(divider);

  // Items
  for (const item of receipt.items) {
    bold(true);
    for (const line of wrapText(item.namaMenu, cols)) pushText(line);
    bold(false);
    const qtyLabel = item.hargaNormal
      ? `${item.jumlah} x ${formatRpPlain(item.hargaSatuan)} (promo)`
      : `${item.jumlah} x ${formatRpPlain(item.hargaSatuan)}`;
    pushText(formatTwoColumn(qtyLabel, formatRpPlain(item.subtotal), cols));
    if (item.catatan) {
      for (const line of wrapText(`  Catatan: ${item.catatan}`, cols)) {
        pushText(line);
      }
    }
  }

  if (receipt.catatanUmum) {
    pushText(divider);
    for (const line of wrapText(`Catatan: ${receipt.catatanUmum}`, cols)) {
      pushText(line);
    }
  }

  pushText(divider);

  // Ringkasan Pembayaran
  pushText(formatTwoColumn('Subtotal', formatRpPlain(receipt.subtotalProduk), cols));
  if (receipt.ongkir > 0) {
    pushText(formatTwoColumn('Ongkir Kurir', formatRpPlain(receipt.ongkir), cols));
  }
  bold(true);
  doubleSize(0x10);
  pushText(formatTwoColumn('TOTAL', formatRpPlain(receipt.totalBayar), cols));
  doubleSize(0x00);
  bold(false);
  pushText(formatTwoColumn('Metode', receipt.metodeBayarLabel, cols));
  pushText(formatTwoColumn('Status', receipt.statusBayarLabel, cols));

  if (receipt.showStampInfo && (receipt.stampSummaryText || receipt.stampProgressText)) {
    pushText(divider);
    align(1);
    bold(true);
    pushText('INFO STAMP');
    bold(false);
    if (receipt.stampSummaryText) {
      for (const line of wrapText(receipt.stampSummaryText, cols)) pushText(line);
    }
    if (receipt.stampProgressText) {
      for (const line of wrapText(receipt.stampProgressText, cols)) pushText(line);
    }
  }

  // Footer
  align(0);
  pushText(divider);
  align(1);
  pushText('Terima kasih telah berkunjung!');
  pushText(`IG ${receipt.instagramHandle} | TikTok ${receipt.tiktokHandle}`);
  pushText('(c) 2026 takeit');

  // Feed 4 lines & partial cut
  pushBytes(0x1b, 0x64, 0x04);
  pushBytes(0x1d, 0x56, 0x42, 0x00);

  return new Uint8Array(chunks);
}

interface MinimalBleCharacteristic {
  properties: { write?: boolean; writeWithoutResponse?: boolean };
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue: (value: BufferSource) => Promise<void>;
}

interface MinimalBleService {
  getCharacteristics: () => Promise<MinimalBleCharacteristic[]>;
}

interface MinimalBleServer {
  connected: boolean;
  connect: () => Promise<MinimalBleServer>;
  disconnect: () => void;
  getPrimaryService: (uuid: string) => Promise<MinimalBleService>;
}

interface MinimalBleDevice {
  name?: string;
  gatt?: MinimalBleServer;
}

interface MinimalNavigatorBluetooth {
  requestDevice: (options: {
    acceptAllDevices: boolean;
    optionalServices: string[];
  }) => Promise<MinimalBleDevice>;
}

const PRINTER_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
];

export interface ConnectedBluetoothPrinter {
  name: string;
  write: (bytes: Uint8Array) => Promise<void>;
  disconnect: () => void;
}

export function isWebBluetoothSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'bluetooth' in navigator &&
    Boolean((navigator as unknown as { bluetooth?: MinimalNavigatorBluetooth }).bluetooth)
  );
}

export async function connectBluetoothPrinter(): Promise<ConnectedBluetoothPrinter> {
  if (!isWebBluetoothSupported()) {
    throw new Error(
      'Browser atau perangkat ini belum mendukung Web Bluetooth. Gunakan tombol "Cetak / PDF" untuk mencetak nota lewat dialog browser.'
    );
  }

  const bt = (navigator as unknown as { bluetooth: MinimalNavigatorBluetooth }).bluetooth;
  const device = await bt.requestDevice({
    acceptAllDevices: true,
    optionalServices: PRINTER_SERVICE_UUIDS,
  });

  if (!device.gatt) {
    throw new Error('Perangkat Bluetooth tidak memiliki layanan cetak GATT.');
  }

  const server = await device.gatt.connect();
  let writableChar: MinimalBleCharacteristic | null = null;

  for (const serviceUuid of PRINTER_SERVICE_UUIDS) {
    try {
      const service = await server.getPrimaryService(serviceUuid);
      const chars = await service.getCharacteristics();
      const found = chars.find(
        (ch) => ch.properties.writeWithoutResponse || ch.properties.write
      );
      if (found) {
        writableChar = found;
        break;
      }
    } catch {
      // Coba UUID layanan thermal printer berikutnya
    }
  }

  if (!writableChar) {
    if (server.connected) server.disconnect();
    throw new Error(
      'Layanan cetak ESC/POS tidak ditemukan pada printer ini. Gunakan "Cetak / PDF" sebagai alternatif.'
    );
  }

  const activeChar = writableChar;
  return {
    name: device.name?.trim() || 'Printer Thermal Bluetooth',
    write: async (bytes: Uint8Array) => {
      const CHUNK = 100;
      for (let i = 0; i < bytes.length; i += CHUNK) {
        const slice = bytes.slice(i, i + CHUNK);
        if (activeChar.properties.writeWithoutResponse && activeChar.writeValueWithoutResponse) {
          await activeChar.writeValueWithoutResponse(slice);
        } else {
          await activeChar.writeValue(slice);
        }
        await new Promise((resolve) => window.setTimeout(resolve, 25));
      }
    },
    disconnect: () => {
      if (server.connected) {
        server.disconnect();
      }
    },
  };
}

export function triggerThermalBrowserPrint(paperWidth: ThermalPaperWidth): void {
  const styleId = 'takeitlab-thermal-page-style';
  let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }

  styleEl.textContent = `@media print { @page { size: ${paperWidth} auto; margin: 0mm; } }`;
  document.body.setAttribute('data-print-receipt', paperWidth);

  const cleanup = () => {
    document.body.removeAttribute('data-print-receipt');
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.setTimeout(() => {
    window.print();
    window.setTimeout(cleanup, 1000);
  }, 60);
}
