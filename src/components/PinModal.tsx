import { useEffect, useState } from 'react';
import { Delete, Lock, X } from 'lucide-react';
import {
  getRemainingLockSeconds,
  loadPinAuthState,
  verifyOwnerPin,
} from '../lib/security';

interface PinModalProps {
  open: boolean;
  title: string;
  description: string;
  onSuccess: () => void;
  onCancel: () => void;
  onFailedAttempt: (attemptsLeft: number) => void;
  onLocked: (seconds: number) => void;
}

export function PinModal({
  open,
  title,
  description,
  onSuccess,
  onCancel,
  onFailedAttempt,
  onLocked,
}: PinModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [lockSeconds, setLockSeconds] = useState(0);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!open) {
      setPin('');
      setError('');
      setChecking(false);
      return;
    }
    const auth = loadPinAuthState();
    setLockSeconds(getRemainingLockSeconds(auth));
  }, [open]);

  useEffect(() => {
    if (!open || lockSeconds <= 0) return;
    const timer = window.setInterval(() => {
      const rem = getRemainingLockSeconds(loadPinAuthState());
      setLockSeconds(rem);
      if (rem === 0) setError('');
    }, 500);
    return () => window.clearInterval(timer);
  }, [open, lockSeconds]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
        return;
      }
      if (lockSeconds > 0 || checking) return;
      if (/^\d$/.test(e.key)) {
        setPin((prev) => (prev.length < 8 ? prev + e.key : prev));
        setError('');
      } else if (e.key === 'Backspace') {
        setPin((prev) => prev.slice(0, -1));
      } else if (e.key === 'Enter' && pin.length >= 4) {
        void submit(pin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!open) return null;

  const isLocked = lockSeconds > 0;

  const appendDigit = (digit: string) => {
    if (isLocked || checking) return;
    setError('');
    setPin((prev) => (prev.length < 8 ? prev + digit : prev));
  };

  const removeDigit = () => {
    if (isLocked || checking) return;
    setPin((prev) => prev.slice(0, -1));
  };

  const submit = async (value: string) => {
    if (value.length < 4 || isLocked || checking) return;
    setChecking(true);
    try {
      const result = await verifyOwnerPin(value);
      if (result.ok) {
        setPin('');
        setError('');
        onSuccess();
      } else if (result.locked) {
        setPin('');
        setLockSeconds(result.remainingSeconds);
        setError(`Terlalu banyak percobaan salah. Terkunci sementara.`);
        if (result.justLocked) onLocked(result.remainingSeconds);
      } else {
        setPin('');
        setError(`PIN salah. Sisa percobaan: ${result.attemptsLeft}`);
        onFailedAttempt(result.attemptsLeft);
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-modal-title"
    >
      <div className="w-full max-w-xs rounded-t-2xl border border-[#E4E6E2] bg-white p-5 sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="pin-modal-title" className="text-base font-semibold text-[#141715]">
              {title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#565E59]">{description}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup modal PIN"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#565E59] hover:bg-[#F2F4F1] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* PIN display */}
        <div className="mt-5 flex h-12 items-center justify-center gap-2.5 rounded-xl border border-[#D8DCD6] bg-[#F6F7F5]">
          {isLocked ? (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[#991B1B] tabular-nums">
              <Lock className="h-4 w-4" />
              Terkunci {lockSeconds} dtk
            </span>
          ) : pin.length === 0 ? (
            <span className="text-xs text-[#737C76]">Masukkan PIN Owner</span>
          ) : (
            Array.from({ length: pin.length }).map((_, idx) => (
              <span
                key={idx}
                className="h-2.5 w-2.5 rounded-full bg-[#1B4332]"
                aria-hidden="true"
              />
            ))
          )}
        </div>

        {error && (
          <p className="mt-2.5 text-center text-xs font-medium text-[#991B1B]" role="alert">
            {error}
          </p>
        )}

        {/* Keypad */}
        <div className="mt-4 grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={isLocked || checking}
              onClick={() => appendDigit(digit)}
              className="flex h-12 items-center justify-center rounded-xl border border-[#E4E6E2] bg-white font-mono text-lg font-medium text-[#141715] transition-colors hover:bg-[#F2F4F1] active:scale-[0.98] disabled:opacity-45 cursor-pointer"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            disabled={isLocked || checking}
            onClick={() => {
              setPin('');
              setError('');
            }}
            className="flex h-12 items-center justify-center rounded-xl border border-[#E4E6E2] bg-[#F6F7F5] text-xs font-medium text-[#565E59] hover:bg-[#EBEEEA] disabled:opacity-45 cursor-pointer"
          >
            Hapus
          </button>
          <button
            type="button"
            disabled={isLocked || checking}
            onClick={() => appendDigit('0')}
            className="flex h-12 items-center justify-center rounded-xl border border-[#E4E6E2] bg-white font-mono text-lg font-medium text-[#141715] transition-colors hover:bg-[#F2F4F1] active:scale-[0.98] disabled:opacity-45 cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            disabled={isLocked || checking}
            onClick={removeDigit}
            aria-label="Hapus satu digit"
            className="flex h-12 items-center justify-center rounded-xl border border-[#E4E6E2] bg-[#F6F7F5] text-[#141715] hover:bg-[#EBEEEA] disabled:opacity-45 cursor-pointer"
          >
            <Delete className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          disabled={isLocked || checking || pin.length < 4}
          onClick={() => void submit(pin)}
          className="mt-4 h-12 w-full rounded-xl bg-[#1B4332] text-sm font-semibold text-white transition-colors hover:bg-[#153527] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
        >
          {checking ? 'Memverifikasi...' : 'Verifikasi PIN'}
        </button>

        <p className="mt-3 text-center text-[11px] text-[#737C76]">
          Hash SHA-256 + salt · Percobaan salah dicatat di audit log
        </p>
      </div>
    </div>
  );
}
