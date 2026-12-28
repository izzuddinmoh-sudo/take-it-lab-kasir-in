import React, { useEffect, useMemo, useState } from 'react';
import { KeyRound, Lock, LockOpen, ShieldCheck, UserCheck } from 'lucide-react';
import type { StaffMember } from '../lib/types';
import {
  getDemoCodeHint,
  getStaffGateLockSeconds,
  verifyStaffCodeForMember,
} from '../lib/security';

interface StaffLoginGateProps {
  outletName: string;
  logoDataUrl?: string;
  staff: StaffMember[];
  demoModeEnabled: boolean;
  initialStaffId?: string;
  onStaffAuthenticated: (staff: StaffMember) => void;
  onFailedAttempt: (staffName: string, remainingAttempts: number, locked: boolean) => void;
  onRequestOwnerMode: () => void;
}

export const StaffLoginGate: React.FC<StaffLoginGateProps> = ({
  outletName,
  logoDataUrl,
  staff,
  demoModeEnabled,
  initialStaffId,
  onStaffAuthenticated,
  onFailedAttempt,
  onRequestOwnerMode,
}) => {
  const activeStaff = useMemo(() => staff.filter((s) => s.active), [staff]);
  const [selectedId, setSelectedId] = useState<string>(
    () =>
      (initialStaffId && activeStaff.some((s) => s.id === initialStaffId)
        ? initialStaffId
        : activeStaff[0]?.id) || ''
  );
  const [code, setCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [lockSeconds, setLockSeconds] = useState(() => getStaffGateLockSeconds());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!activeStaff.some((s) => s.id === selectedId)) {
      setSelectedId(activeStaff[0]?.id || '');
    }
  }, [activeStaff, selectedId]);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const t = window.setInterval(() => {
      const rem = getStaffGateLockSeconds();
      setLockSeconds(rem);
      if (rem <= 0) setErrorMsg('');
    }, 1000);
    return () => window.clearInterval(t);
  }, [lockSeconds]);

  const selectedMember = useMemo(
    () => activeStaff.find((s) => s.id === selectedId) || activeStaff[0],
    [activeStaff, selectedId]
  );

  const selectedHasCode = Boolean(
    selectedMember?.accessCodeSalt && selectedMember?.accessCodeHash
  );
  const demoHint =
    demoModeEnabled && selectedMember?.isDemoCode
      ? getDemoCodeHint(selectedMember.id)
      : null;

  const hasAnyDemoCode =
    demoModeEnabled && activeStaff.some((s) => s.isDemoCode && s.accessCodeHash);

  const handleSelectStaff = (id: string) => {
    setSelectedId(id);
    setCode('');
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || lockSeconds > 0 || !selectedMember) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await verifyStaffCodeForMember(code, selectedMember);
      if (res.ok && res.staffId) {
        setCode('');
        onStaffAuthenticated(selectedMember);
        return;
      }
      if (res.locked) {
        setLockSeconds(res.remainingSeconds);
      }
      setErrorMsg(res.error || 'Kode staf tidak valid.');
      if (selectedHasCode && code.trim()) {
        onFailedAttempt(selectedMember.name, res.attemptsLeft, res.locked);
      }
      setCode('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#141715]/28 backdrop-blur-[2px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Masuk Aplikasi"
    >
      <div className="w-full max-w-[400px] bg-white/98 rounded-2xl border border-[#E4E6E2] p-5 shadow-2xl my-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {logoDataUrl ? (
              <img
                src={logoDataUrl}
                alt={outletName}
                className="w-11 h-11 rounded-xl object-cover border border-[#E4E6E2] bg-white shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-accent text-white flex items-center justify-center font-bold text-base shrink-0">
                {outletName
                  .split(' ')
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join('')
                  .toUpperCase() || 'TL'}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="text-[17px] font-bold text-[#141715] leading-tight truncate">
                  {outletName}
                </h1>
                {hasAnyDemoCode && (
                  <span className="px-1.5 py-0.5 rounded-md bg-[#EBF3EE] text-accent text-[10px] font-bold tracking-wide uppercase">
                    Mode Demo
                  </span>
                )}
              </div>
              <p className="text-[12px] text-[#565E59] flex items-center gap-1 mt-0.5">
                <Lock className="w-3 h-3 text-[#565E59]" />
                <span>Tampilan awal terkunci · pilih posisi untuk masuk</span>
              </p>
            </div>
          </div>
        </div>

        {/* Role & Name Selector */}
        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {activeStaff.length > 0 && (
            <div>
              <label
                htmlFor="gate-staff-select"
                className="block text-[12px] font-semibold text-[#141715] mb-1.5"
              >
                Posisi & Nama Staf
              </label>
              <div className="grid grid-cols-2 gap-1.5 mb-2">
                {activeStaff.slice(0, 4).map((member) => {
                  const selected = selectedMember?.id === member.id;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => handleSelectStaff(member.id)}
                      className={`px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-accent bg-[#EBF3EE] text-[#141715]'
                          : 'border-[#E4E6E2] bg-[#F6F7F5] text-[#3F4641] hover:bg-[#EEF0EC]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <UserCheck
                          className={`w-3.5 h-3.5 shrink-0 ${
                            selected ? 'text-accent' : 'text-[#848C86]'
                          }`}
                        />
                        <span className="text-[12px] font-bold truncate">{member.role}</span>
                      </div>
                      <div className="text-[11px] text-[#565E59] truncate pl-5">
                        {member.name}
                      </div>
                    </button>
                  );
                })}
              </div>
              {activeStaff.length > 4 && (
                <select
                  id="gate-staff-select"
                  value={selectedMember?.id || ''}
                  onChange={(e) => handleSelectStaff(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] bg-white text-[13px] font-medium text-[#141715] outline-none"
                >
                  {activeStaff.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.role} · {member.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Code Input for Selected Member */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="staff-access-code"
                className="text-[12px] font-semibold text-[#141715]"
              >
                Kode Khusus {selectedMember ? `(${selectedMember.name})` : ''}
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
                id="staff-access-code"
                type="password"
                autoComplete="off"
                autoFocus
                disabled={lockSeconds > 0 || submitting || !selectedMember}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={
                  selectedMember
                    ? `Masukkan kode milik ${selectedMember.name}`
                    : 'Pilih posisi staf'
                }
                className="w-full h-11 pl-10 pr-3 rounded-xl border border-[#D4D8D1] bg-white text-[14px] tracking-widest font-semibold text-[#141715] outline-none focus:ring-2 focus:ring-accent disabled:bg-[#F6F7F5] disabled:text-[#848C86]"
              />
            </div>
            {selectedMember && !selectedHasCode && (
              <p className="mt-1.5 text-[11px] text-[#565E59]">
                Kode untuk {selectedMember.name} belum diatur oleh Owner.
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

          <button
            type="submit"
            disabled={
              lockSeconds > 0 ||
              submitting ||
              !selectedMember ||
              !selectedHasCode ||
              !code.trim()
            }
            className="w-full min-h-[44px] rounded-xl bg-accent text-white text-[14px] font-bold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition-opacity"
          >
            {submitting ? 'Memeriksa...' : 'Masuk Aplikasi'}
          </button>
        </form>

        {/* Owner Escalation */}
        <div className="mt-4 pt-3.5 border-t border-[#E4E6E2] flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onRequestOwnerMode}
            className="w-full min-h-[40px] px-3 rounded-xl border border-[#E4E6E2] bg-[#F6F7F5] text-[#141715] text-[12px] font-semibold flex items-center justify-center gap-1.5 hover:bg-[#EEF0EC] cursor-pointer"
          >
            <LockOpen className="w-3.5 h-3.5 text-accent" />
            <span>Masuk Mode Owner (PIN)</span>
          </button>
          <div className="flex items-center gap-1 text-[11px] text-[#7A827D]">
            <ShieldCheck className="w-3.5 h-3.5 text-accent" />
            <span>Validasi kode hash SHA-256 & hak akses per posisi</span>
          </div>
        </div>
      </div>
    </div>
  );
};
