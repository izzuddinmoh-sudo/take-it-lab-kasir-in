import { useState, type FormEvent } from 'react';
import { ArrowLeft, ClipboardList, LayoutDashboard, Lock } from 'lucide-react';
import { buildRoutePath } from '../../utils/routing';
import { BrandLogo } from './BrandLogo';

interface StaffPinGateProps {
  role: 'kasir' | 'owner';
  namaWarkop: string;
  expectedPin: string;
  onUnlock: () => void;
  onSwitchRole: (role: 'kasir' | 'owner') => void;
  onBackToCustomer: () => void;
}

/**
 * Gerbang login PIN sederhana untuk rute khusus staf (/kasir dan /owner).
 * Tidak menampilkan data antrean, omzet, atau jumlah pelanggan sebelum PIN valid.
 */
export function StaffPinGate({
  role,
  namaWarkop,
  expectedPin,
  onUnlock,
  onSwitchRole,
  onBackToCustomer,
}: StaffPinGateProps) {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const isOwner = role === 'owner';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    const target = expectedPin.trim();
    if (cleaned.length > 0 && target.length > 0 && cleaned === target) {
      setPinInput('');
      setPinError('');
      onUnlock();
      return;
    }
    setPinError(
      isOwner
        ? 'PIN Owner salah. Silakan coba lagi.'
        : 'PIN Kasir salah. Silakan coba lagi.'
    );
    setPinInput('');
  };

  const handleRoleToggle = (nextRole: 'kasir' | 'owner') => {
    if (nextRole === role) return;
    setPinInput('');
    setPinError('');
    onSwitchRole(nextRole);
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:py-20">
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-line/80 bg-surface p-7 sm:p-9 shadow-card space-y-6"
      >
        <div className="space-y-3 text-center">
          <div className="flex justify-center">
            <BrandLogo size="lg" ringTone="line" alt={`Logo ${namaWarkop}`} />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted">
              {namaWarkop}
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-ink">
              {isOwner ? 'Akses Khusus Owner' : 'Akses Khusus Kasir'}
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-muted leading-relaxed">
            {isOwner
              ? 'Masukkan PIN Owner untuk membuka laporan penjualan lengkap, data pelanggan, dan pengaturan kedai.'
              : 'Masukkan PIN Kasir untuk membuka antrean pesanan masuk, konfirmasi bayar, dan pencatatan stamp.'}
          </p>
        </div>

        {/* Pilihan cepat gerbang Kasir / Owner */}
        <div
          className="grid grid-cols-2 gap-1 rounded-full bg-subtle p-1"
          role="tablist"
          aria-label="Pilih akses staf"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isOwner}
            onClick={() => handleRoleToggle('kasir')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 px-3 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              !isOwner
                ? 'bg-pandan text-ivory shadow-soft'
                : 'text-muted hover:text-ink'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kasir</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isOwner}
            onClick={() => handleRoleToggle('owner')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 px-3 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
              isOwner
                ? 'bg-pandan text-ivory shadow-soft'
                : 'text-muted hover:text-ink'
            }`}
          >
            <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Owner</span>
          </button>
        </div>

        <div className="space-y-2">
          <label
            htmlFor="staff-pin-input"
            className="block text-xs font-medium text-muted"
          >
            {isOwner ? 'PIN Owner' : 'PIN Kasir'}
          </label>
          <input
            id="staff-pin-input"
            type="password"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            maxLength={6}
            value={pinInput}
            onChange={(e) => {
              setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
              if (pinError) setPinError('');
            }}
            placeholder="Masukkan 4–6 digit PIN"
            className="w-full rounded-2xl border border-line bg-canvas px-4 py-3.5 text-center text-lg font-mono tabular-nums tracking-[0.35em] text-ink placeholder:font-sans placeholder:text-sm placeholder:tracking-normal placeholder:text-muted/70 focus:border-pandan focus:bg-surface focus:outline-none transition-colors"
          />
          {pinError && (
            <p role="alert" className="text-xs font-medium text-alert text-center pt-1">
              {pinError}
            </p>
          )}
        </div>

        <button
          type="submit"
          className="inline-flex w-full min-h-[46px] items-center justify-center gap-2 rounded-full bg-pandan px-5 py-3 text-sm font-semibold text-ivory hover:bg-pandan-hover transition-colors shadow-soft"
        >
          <Lock className="h-4 w-4 text-white/85" aria-hidden="true" />
          <span>{isOwner ? 'Buka Dasbor Owner' : 'Buka Layar Kasir'}</span>
        </button>

        <div className="pt-4 border-t border-line/80 text-center space-y-2.5 text-xs text-muted">
          <p>Lupa PIN? Hubungi admin untuk reset PIN.</p>
          <a
            href={buildRoutePath('customer')}
            onClick={(e) => {
              e.preventDefault();
              onBackToCustomer();
            }}
            className="inline-flex items-center justify-center gap-1.5 font-medium text-pandan underline underline-offset-4 hover:text-pandan-hover"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke Halaman Utama</span>
          </a>
        </div>
      </form>
    </div>
  );
}
