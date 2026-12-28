import React, { useEffect, useState } from 'react';
import { KeyRound, LockOpen, ShieldCheck, X } from 'lucide-react';
import type { StaffMember } from '../lib/types';
import {
  getDemoCodeHint,
  getStaffGateLockSeconds,
  verifyStaffCodeForMember,
} from '../lib/security';

interface RoleSwitchModalProps {
  open: boolean;
  targetStaff: StaffMember | null;
  demoModeEnabled: boolean;
  onCancel: () => void;
  onAuthenticated: (staff: StaffMember) => void;
  onFailedAttempt: (staffName: string, remainingAttempts: number, locked: boolean) => void;
  onRequestOwnerMode: () => void;
}

export const RoleSwitchModal: React.FC<RoleSwitchModalProps> = ({
  open,
  targetStaff,
  demoModeEnabled,
  onCancel,
  onAuthenticated,
  onFailedAttempt,
  onRequestOwnerMode,
}) => {
  const [code, setCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [lockSeconds, setLockSeconds] = useState(() => getStaffGateLockSeconds());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCode('');
    setErrorMsg('');
    setLockSeconds(getStaffGateLockSeconds());
  }, [open, targetStaff?.id]);

  useEffect(() => {
    if (!open || lockSeconds <= 0) return;
    const t = window.setInterval(() => {
      const rem = getStaffGateLockSeconds();
      setLockSeconds(rem);
      if (rem <= 0) setErrorMsg('');
    }, 1000);
    return () => window.clearInterval(t);
  }, [open, lockSeconds]);

  if (!open || !targetStaff) return null;

  const hasCode = Boolean(targetStaff.accessCodeSalt && targetStaff.accessCodeHash);
  const demoHint =
    demoModeEnabled && targetStaff.isDemoCode ? getDemoCodeHint(targetStaff.id) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || lockSeconds > 0) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await verifyStaffCodeForMember(code, targetStaff);
      if (res.ok && res.staffId) {
        setCode('');
        onAuthenticated(targetStaff);
        return;
      }
      if (res.locked) {
        setLockSeconds(res.remainingSeconds);
      }
      setErrorMsg(res.error || 'Kode staf tidak valid.');
      if (hasCode && code.trim()) {
        onFailedAttempt(targetStaff.name, res.attemptsLeft, res.locked);
      }
      setCode('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Ganti ke ${targetStaff.name}`}
    >
      <div className="w-full max-w-sm rounded-2xl border border-[#E4E6E2] bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-[16px] font-bold text-[#141715]">
                Ganti ke {targetStaff.role} · {targetStaff.name}
              </h2>
              {demoHint && (
                <span className="px-1.5 py-0.5 rounded bg-[#EBF3EE] text-accent text-[10px] font-bold uppercase">
                  Mode Demo
                </span>
              )}
            </div>
            <p className="text-[12px] text-[#565E59] mt-0.5">
              Wajib verifikasi kode khusus milik {targetStaff.name} untuk berpindah posisi.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#565E59] hover:bg-[#F2F4F1] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="switch-staff-code"
                className="text-[12px] font-semibold text-[#141715]"
              >
                Kode Khusus {targetStaff.name}
              </label>
              {demoHint && (
                <span className="text-[11px] text-[#565E59]">
                  Demo:{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setCode(demoHint);
                      setErrorMsg('');
                    }}
                    className="font-mono font-bold text-accent underline underline-offset-2 cursor-pointer"
                  >
                    {demoHint}
                  </button>
                </span>
              )}
            </div>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#565E59] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="switch-staff-code"
                type="password"
                autoComplete="off"
                autoFocus
                disabled={lockSeconds > 0 || submitting || !hasCode}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={`Masukkan kode ${targetStaff.name}`}
                className="w-full h-11 pl-10 pr-3 rounded-xl border border-[#D4D8D1] bg-white text-[14px] tracking-widest font-semibold text-[#141715] outline-none focus:ring-2 focus:ring-accent disabled:bg-[#F6F7F5]"
              />
            </div>
            {!hasCode && (
              <p className="mt-1 text-[11px] text-[#565E59]">
                Kode untuk {targetStaff.name} belum diatur oleh Owner.
              </p>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[12px] font-medium text-[#991B1B]">
              {errorMsg}
            </div>
          )}

          {lockSeconds > 0 && (
            <div className="text-center text-[12px] font-semibold text-[#991B1B] tabular-nums">
              Terkunci sementara: {lockSeconds} detik
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 min-h-[42px] rounded-xl border border-[#E4E6E2] bg-white text-[#141715] text-[13px] font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={lockSeconds > 0 || submitting || !hasCode || !code.trim()}
              className="flex-1 min-h-[42px] rounded-xl bg-accent text-white text-[13px] font-bold disabled:opacity-45 cursor-pointer"
            >
              {submitting ? 'Memeriksa...' : 'Verifikasi'}
            </button>
          </div>
        </form>

        <div className="mt-3 pt-3 border-t border-[#E4E6E2] flex items-center justify-between gap-2">
          <span className="flex items-center gap-1 text-[11px] text-[#7A827D]">
            <ShieldCheck className="w-3.5 h-3.5 text-accent" />
            <span>Hash SHA-256</span>
          </span>
          <button
            type="button"
            onClick={onRequestOwnerMode}
            className="text-[12px] font-semibold text-accent flex items-center gap-1 hover:underline cursor-pointer"
          >
            <LockOpen className="w-3.5 h-3.5" />
            <span>Masuk Owner (PIN)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
