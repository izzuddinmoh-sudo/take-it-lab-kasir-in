import { normalizePhoneDigits } from './loyalty';

export const DEVICE_CUSTOMER_KEY = 'irama_kopi_device_customer_v1';

/**
 * Identitas pelanggan yang diingat otomatis di penyimpanan lokal browser perangkat ini.
 * ID internal (`pelangganId`) disimpan di balik layar agar pelanggan tidak perlu menghafalnya.
 */
export interface RememberedCustomer {
  pelangganId?: string;
  nama: string;
  nomorHp: string;
  updatedAt: string;
}

export function loadRememberedCustomer(): RememberedCustomer | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(DEVICE_CUSTOMER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RememberedCustomer>;
    const nama = typeof parsed.nama === 'string' ? parsed.nama.trim() : '';
    const nomorHp = typeof parsed.nomorHp === 'string' ? normalizePhoneDigits(parsed.nomorHp) : '';
    const pelangganId =
      typeof parsed.pelangganId === 'string' && parsed.pelangganId.trim().length > 0
        ? parsed.pelangganId.trim()
        : undefined;
    if (!nama || nomorHp.length < 8) return null;
    return {
      pelangganId,
      nama,
      nomorHp,
      updatedAt:
        typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveRememberedCustomer(data: {
  pelangganId?: string;
  nama: string;
  nomorHp: string;
}): void {
  if (typeof window === 'undefined') return;
  const nama = data.nama.trim();
  const nomorHp = normalizePhoneDigits(data.nomorHp);
  if (nama.length < 2 || nomorHp.length < 8) return;

  const payload: RememberedCustomer = {
    pelangganId: data.pelangganId?.trim() || undefined,
    nama,
    nomorHp,
    updatedAt: new Date().toISOString(),
  };

  try {
    const prev = loadRememberedCustomer();
    if (
      prev &&
      prev.pelangganId === payload.pelangganId &&
      prev.nama === payload.nama &&
      prev.nomorHp === payload.nomorHp
    ) {
      return;
    }
    window.localStorage.setItem(DEVICE_CUSTOMER_KEY, JSON.stringify(payload));
  } catch {
    // Abaikan jika localStorage dibatasi (misal mode privat ketat).
  }
}

export function clearRememberedCustomer(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DEVICE_CUSTOMER_KEY);
  } catch {
    // Abaikan jika localStorage dibatasi.
  }
}
