import type { PinAuthState } from './types';

const PIN_STORAGE_KEY = 'takeitlab_owner_pin_auth_v1';
const MAX_ATTEMPTS = 3;
const BASE_LOCK_MS = 60_000; // 60 seconds
const ESCALATED_LOCK_MS = 180_000; // 3 minutes

// Pre-computed salted SHA-256 hash for initial owner setup (no raw PIN stored in code or localStorage).
const DEFAULT_SALT = 'til_v1_9f8e7d6c5b4a';
const DEFAULT_HASH =
  'fdcc8eae2b3e2d60e336f4165a8616ae0c40176c4b24c34630249ebdcc167f36';

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i += 1) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

/**
 * Pure-JS SHA-256 fallback so hashing still works even if a browser runs in an
 * insecure local context where crypto.subtle is unavailable.
 */
function sha256Fallback(ascii: string): string {
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';
  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;
  const isComposite: Record<number, boolean> = {};

  for (let candidate = 2; primeCounter < 64; candidate += 1) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      primeCounter += 1;
    }
  }

  let msg = ascii + '\x80';
  while ((msg.length % 64) - 56) msg += '\x00';
  for (let i = 0; i < msg.length; i += 1) {
    const j = msg.charCodeAt(i);
    if (j >> 8) throw new Error('UTF-8 encoding required');
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);
    for (let i = 0; i < 64; i += 1) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash.unshift((temp1 + temp2) | 0);
      hash.pop();
      hash[4] = (hash[4] + temp1) | 0;
    }

    for (let i = 0; i < 8; i += 1) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i += 1) {
    for (let j = 3; j + 1; j -= 1) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

export function generateSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return (
      'til_' +
      Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
    );
  }
  return 'til_' + Date.now().toString(16) + Math.random().toString(16).slice(2, 10);
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const input = `${salt}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return sha256Fallback(input);
}

export function loadPinAuthState(): PinAuthState {
  try {
    const raw = localStorage.getItem(PIN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PinAuthState>;
      if (parsed.salt && parsed.hash) {
        return {
          salt: parsed.salt,
          hash: parsed.hash,
          failedAttempts: typeof parsed.failedAttempts === 'number' ? parsed.failedAttempts : 0,
          lockedUntil: typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : null,
          lockCount: typeof parsed.lockCount === 'number' ? parsed.lockCount : 0,
        };
      }
    }
  } catch {
    // ignore storage read errors
  }

  const initial: PinAuthState = {
    salt: DEFAULT_SALT,
    hash: DEFAULT_HASH,
    failedAttempts: 0,
    lockedUntil: null,
    lockCount: 0,
  };
  savePinAuthState(initial);
  return initial;
}

export function savePinAuthState(state: PinAuthState): void {
  try {
    localStorage.setItem(PIN_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage write errors
  }
}

export function getRemainingLockSeconds(state: PinAuthState): number {
  if (!state.lockedUntil) return 0;
  const diff = state.lockedUntil - Date.now();
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

export interface PinVerifyResult {
  ok: boolean;
  locked: boolean;
  remainingSeconds: number;
  attemptsLeft: number;
  justLocked: boolean;
  nextState: PinAuthState;
}

export async function verifyOwnerPin(pin: string): Promise<PinVerifyResult> {
  const current = loadPinAuthState();
  const rem = getRemainingLockSeconds(current);
  if (rem > 0) {
    return {
      ok: false,
      locked: true,
      remainingSeconds: rem,
      attemptsLeft: 0,
      justLocked: false,
      nextState: current,
    };
  }

  // Clear expired lock before evaluating
  const cleanState: PinAuthState =
    current.lockedUntil !== null
      ? { ...current, lockedUntil: null, failedAttempts: 0 }
      : { ...current };

  const computed = await hashPin(pin, cleanState.salt);
  if (constantTimeEqual(computed, cleanState.hash)) {
    const nextState: PinAuthState = {
      ...cleanState,
      failedAttempts: 0,
      lockedUntil: null,
    };
    savePinAuthState(nextState);
    return {
      ok: true,
      locked: false,
      remainingSeconds: 0,
      attemptsLeft: MAX_ATTEMPTS,
      justLocked: false,
      nextState,
    };
  }

  const nextAttempts = cleanState.failedAttempts + 1;
  if (nextAttempts >= MAX_ATTEMPTS) {
    const nextLockCount = cleanState.lockCount + 1;
    const duration = nextLockCount >= 2 ? ESCALATED_LOCK_MS : BASE_LOCK_MS;
    const nextState: PinAuthState = {
      ...cleanState,
      failedAttempts: nextAttempts,
      lockedUntil: Date.now() + duration,
      lockCount: nextLockCount,
    };
    savePinAuthState(nextState);
    return {
      ok: false,
      locked: true,
      remainingSeconds: Math.ceil(duration / 1000),
      attemptsLeft: 0,
      justLocked: true,
      nextState,
    };
  }

  const nextState: PinAuthState = {
    ...cleanState,
    failedAttempts: nextAttempts,
    lockedUntil: null,
  };
  savePinAuthState(nextState);
  return {
    ok: false,
    locked: false,
    remainingSeconds: 0,
    attemptsLeft: MAX_ATTEMPTS - nextAttempts,
    justLocked: false,
    nextState,
  };
}

export async function updateOwnerPin(
  currentPin: string,
  newPin: string
): Promise<{ ok: boolean; error?: string }> {
  if (!/^\d{4,8}$/.test(newPin)) {
    return { ok: false, error: 'PIN baru harus 4–8 digit angka.' };
  }
  const verify = await verifyOwnerPin(currentPin);
  if (!verify.ok) {
    return {
      ok: false,
      error: verify.locked
        ? `PIN terkunci sementara (${verify.remainingSeconds} dtk).`
        : `PIN lama salah. Sisa percobaan: ${verify.attemptsLeft}.`,
    };
  }
  const newSalt = generateSalt();
  const newHash = await hashPin(newPin, newSalt);
  savePinAuthState({
    salt: newSalt,
    hash: newHash,
    failedAttempts: 0,
    lockedUntil: null,
    lockCount: 0,
  });
  return { ok: true };
}

/* ================= STAFF ACCESS CODE GATE ================= */

const STAFF_GATE_KEY = 'takeitlab_staff_gate_auth_v1';
const STAFF_MAX_ATTEMPTS = 5;
const STAFF_LOCK_MS = 60_000;

interface StaffGateThrottle {
  failedAttempts: number;
  lockedUntil: number | null;
}

export function loadStaffGateThrottle(): StaffGateThrottle {
  try {
    const raw = localStorage.getItem(STAFF_GATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StaffGateThrottle>;
      return {
        failedAttempts: typeof parsed.failedAttempts === 'number' ? parsed.failedAttempts : 0,
        lockedUntil: typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : null,
      };
    }
  } catch {
    // ignore storage read errors
  }
  return { failedAttempts: 0, lockedUntil: null };
}

function saveStaffGateThrottle(next: StaffGateThrottle): void {
  try {
    localStorage.setItem(STAFF_GATE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage write errors
  }
}

export function getStaffGateLockSeconds(): number {
  const st = loadStaffGateThrottle();
  if (!st.lockedUntil) return 0;
  const diff = st.lockedUntil - Date.now();
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

export async function createStaffCodeCredential(
  rawCode: string
): Promise<{ ok: boolean; salt?: string; hash?: string; error?: string }> {
  const normalized = rawCode.trim();
  if (normalized.length < 4 || normalized.length > 20) {
    return { ok: false, error: 'Kode akses staf harus 4–20 karakter.' };
  }
  if (!/^[a-zA-Z0-9]+$/.test(normalized)) {
    return { ok: false, error: 'Kode akses staf hanya boleh huruf dan angka.' };
  }
  const salt = generateSalt();
  const hash = await hashPin(normalized, salt);
  return { ok: true, salt, hash };
}

export interface StaffCodeVerifyResult {
  ok: boolean;
  staffId?: string;
  locked: boolean;
  remainingSeconds: number;
  attemptsLeft: number;
  error?: string;
}

export interface DemoStaffHash {
  salt: string;
  hash: string;
  hint: string;
}

// Pre-computed salted SHA-256 hashes for optional client demo roles (can be cleared in Pengaturan).
export const DEMO_STAFF_CREDENTIALS: Record<string, DemoStaffHash> = {
  staff_raka: {
    salt: 'til_demo_raka_9a2c',
    hash: 'e8b971cc1300370b8819ae160a4cf9b4454185298688f1db99935f666a487268',
    hint: 'KSR1',
  },
  staff_dinda: {
    salt: 'til_demo_dinda_4b7e',
    hash: '7feb189dad954b7bd761498c91cd97e69cbcc050e8e957a6f0009cca3344c765',
    hint: 'BRS1',
  },
  staff_bima: {
    salt: 'til_demo_bima_7d1f',
    hash: '5db6d3cc4196e0f45c4527b2528e1d18b24d2b8f0a5d1850845e505aca59f5d9',
    hint: 'KOK1',
  },
  staff_supervisor: {
    salt: 'til_demo_spv_3c8a',
    hash: '25a07e681dd4c601fd1da8d2ea91710a31190357e4f53dbc1a2c17a5205d29c3',
    hint: 'SPV1',
  },
};

export function getDemoCodeHint(staffId: string): string | null {
  return DEMO_STAFF_CREDENTIALS[staffId]?.hint || null;
}

export async function verifyStaffCodeForMember(
  rawCode: string,
  member: { id: string; name: string; active: boolean; accessCodeSalt?: string; accessCodeHash?: string } | undefined
): Promise<StaffCodeVerifyResult> {
  const lockSec = getStaffGateLockSeconds();
  if (lockSec > 0) {
    return {
      ok: false,
      locked: true,
      remainingSeconds: lockSec,
      attemptsLeft: 0,
      error: `Terlalu banyak percobaan. Coba lagi dalam ${lockSec} detik.`,
    };
  }

  if (!member || !member.active) {
    return {
      ok: false,
      locked: false,
      remainingSeconds: 0,
      attemptsLeft: STAFF_MAX_ATTEMPTS,
      error: 'Pilih posisi/nama staf yang aktif.',
    };
  }

  if (!member.accessCodeSalt || !member.accessCodeHash) {
    return {
      ok: false,
      locked: false,
      remainingSeconds: 0,
      attemptsLeft: STAFF_MAX_ATTEMPTS,
      error: `Kode untuk ${member.name} belum diatur oleh Owner.`,
    };
  }

  const normalized = rawCode.trim();
  if (!normalized) {
    return {
      ok: false,
      locked: false,
      remainingSeconds: 0,
      attemptsLeft: STAFF_MAX_ATTEMPTS,
      error: `Masukkan kode khusus untuk ${member.name}.`,
    };
  }

  const computed = await hashPin(normalized, member.accessCodeSalt);
  if (constantTimeEqual(computed, member.accessCodeHash)) {
    saveStaffGateThrottle({ failedAttempts: 0, lockedUntil: null });
    return {
      ok: true,
      staffId: member.id,
      locked: false,
      remainingSeconds: 0,
      attemptsLeft: STAFF_MAX_ATTEMPTS,
    };
  }

  const current = loadStaffGateThrottle();
  const baseAttempts = current.lockedUntil !== null ? 0 : current.failedAttempts;
  const nextAttempts = baseAttempts + 1;
  if (nextAttempts >= STAFF_MAX_ATTEMPTS) {
    saveStaffGateThrottle({
      failedAttempts: nextAttempts,
      lockedUntil: Date.now() + STAFF_LOCK_MS,
    });
    return {
      ok: false,
      locked: true,
      remainingSeconds: Math.ceil(STAFF_LOCK_MS / 1000),
      attemptsLeft: 0,
      error: 'Terlalu banyak percobaan gagal. Dikunci sementara 60 detik.',
    };
  }

  saveStaffGateThrottle({ failedAttempts: nextAttempts, lockedUntil: null });
  const left = STAFF_MAX_ATTEMPTS - nextAttempts;
  return {
    ok: false,
    locked: false,
    remainingSeconds: 0,
    attemptsLeft: left,
    error: `Kode untuk ${member.name} salah. Sisa percobaan: ${left}.`,
  };
}

export async function verifyStaffCodeAgainstList(
  rawCode: string,
  staffList: { id: string; active: boolean; accessCodeSalt?: string; accessCodeHash?: string }[]
): Promise<StaffCodeVerifyResult> {
  const lockSec = getStaffGateLockSeconds();
  if (lockSec > 0) {
    return {
      ok: false,
      locked: true,
      remainingSeconds: lockSec,
      attemptsLeft: 0,
      error: `Terlalu banyak percobaan. Coba lagi dalam ${lockSec} detik.`,
    };
  }

  const normalized = rawCode.trim();
  const configuredStaff = staffList.filter(
    (s) => s.active && Boolean(s.accessCodeSalt && s.accessCodeHash)
  );
  if (configuredStaff.length === 0) {
    return {
      ok: false,
      locked: false,
      remainingSeconds: 0,
      attemptsLeft: STAFF_MAX_ATTEMPTS,
      error: 'Belum ada kode staf aktif. Masuk Mode Owner untuk membuat kode staf.',
    };
  }

  if (!normalized) {
    return {
      ok: false,
      locked: false,
      remainingSeconds: 0,
      attemptsLeft: STAFF_MAX_ATTEMPTS,
      error: 'Masukkan kode khusus staf.',
    };
  }

  let matchedId: string | undefined;
  for (const s of configuredStaff) {
    const computed = await hashPin(normalized, s.accessCodeSalt!);
    if (constantTimeEqual(computed, s.accessCodeHash!)) {
      matchedId = s.id;
    }
  }

  if (matchedId) {
    saveStaffGateThrottle({ failedAttempts: 0, lockedUntil: null });
    return {
      ok: true,
      staffId: matchedId,
      locked: false,
      remainingSeconds: 0,
      attemptsLeft: STAFF_MAX_ATTEMPTS,
    };
  }

  const current = loadStaffGateThrottle();
  const baseAttempts = current.lockedUntil !== null ? 0 : current.failedAttempts;
  const nextAttempts = baseAttempts + 1;
  if (nextAttempts >= STAFF_MAX_ATTEMPTS) {
    saveStaffGateThrottle({
      failedAttempts: nextAttempts,
      lockedUntil: Date.now() + STAFF_LOCK_MS,
    });
    return {
      ok: false,
      locked: true,
      remainingSeconds: Math.ceil(STAFF_LOCK_MS / 1000),
      attemptsLeft: 0,
      error: 'Terlalu banyak percobaan gagal. Dikunci sementara 60 detik.',
    };
  }

  saveStaffGateThrottle({ failedAttempts: nextAttempts, lockedUntil: null });
  const left = STAFF_MAX_ATTEMPTS - nextAttempts;
  return {
    ok: false,
    locked: false,
    remainingSeconds: 0,
    attemptsLeft: left,
    error: `Kode staf tidak valid. Sisa percobaan: ${left}.`,
  };
}

