import {
  ClipboardList,
  FileBarChart2,
  LayoutDashboard,
  Lock,
  Megaphone,
  QrCode,
  Search,
  Settings,
  Stamp,
  Store,
  Users,
} from 'lucide-react';
import type { RoleTab } from '../../types/warkop';
import type { OwnerSubTab } from '../owner/OwnerView';

interface StaffSidebarProps {
  role: 'kasir' | 'owner';
  namaWarkop: string;
  activeCashierName: string;
  pendingOrderCount: number;
  customerCount: number;
  ownerSubTab: OwnerSubTab;
  onChangeOwnerSubTab: (tab: OwnerSubTab) => void;
  onSwitchRole: (role: RoleTab) => void;
  onKasirJump: (target: 'antrean' | 'cari' | 'stamp') => void;
  onLockStaff: () => void;
}

const OWNER_NAV_ITEMS: Array<{
  id: OwnerSubTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'ringkasan', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'laporan', label: 'Laporan', icon: FileBarChart2 },
  { id: 'pelanggan', label: 'Pelanggan', icon: Users },
  { id: 'broadcast', label: 'Template Broadcast', icon: Megaphone },
  { id: 'qr', label: 'QR Meja', icon: QrCode },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
];

/**
 * Panel navigasi samping kiri khusus layar lebar (tablet/desktop) untuk peran Kasir & Owner
 * yang sudah terbuka lewat PIN. Tidak pernah dirender pada halaman Customer atau layar HP standar.
 */
export function StaffSidebar({
  role,
  namaWarkop,
  activeCashierName,
  pendingOrderCount,
  customerCount,
  ownerSubTab,
  onChangeOwnerSubTab,
  onSwitchRole,
  onKasirJump,
  onLockStaff,
}: StaffSidebarProps) {
  return (
    <aside
      aria-label={role === 'kasir' ? 'Navigasi layar kasir' : 'Navigasi dasbor owner'}
      className="hidden md:flex md:w-60 lg:w-64 shrink-0 flex-col border-r border-line/80 bg-surface sticky top-16 h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain"
    >
      <div className="flex flex-1 flex-col p-4 gap-6">
        {/* Ringkasan peran aktif */}
        <div className="rounded-2xl bg-canvas border border-line/80 px-3.5 py-3 space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-sage">
            {role === 'kasir' ? 'Operasional Harian' : 'Panel Manajemen'}
          </div>
          <div className="font-display text-sm font-bold text-ink truncate">
            {role === 'kasir' ? 'Layar Kasir' : 'Dasbor Owner'}
          </div>
          {role === 'kasir' && (
            <div className="text-xs text-muted truncate">
              {activeCashierName ? `Kasir: ${activeCashierName}` : 'Belum memilih nama kasir'}
            </div>
          )}
        </div>

        {/* Menu utama sesuai peran */}
        <nav aria-label="Menu bagian aktif" className="space-y-1.5">
          <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted/80">
            {role === 'kasir' ? 'Pintasan Kasir' : 'Menu Owner'}
          </div>

          {role === 'kasir' ? (
            <>
              <button
                type="button"
                onClick={() => onKasirJump('antrean')}
                className="flex w-full items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm font-medium text-ink hover:bg-canvas hover:text-pandan transition-colors text-left"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <ClipboardList className="h-4 w-4 text-pandan shrink-0" aria-hidden="true" />
                  <span className="truncate">Antrean Pesanan</span>
                </span>
                {pendingOrderCount > 0 && (
                  <span className="font-sans text-xs font-bold tabular-nums text-pandan shrink-0">
                    {pendingOrderCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onKasirJump('cari')}
                className="flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm font-medium text-ink hover:bg-canvas hover:text-pandan transition-colors text-left"
              >
                <Search className="h-4 w-4 text-pandan shrink-0" aria-hidden="true" />
                <span className="truncate">Cari Pelanggan</span>
              </button>
              <button
                type="button"
                onClick={() => onKasirJump('stamp')}
                className="flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm font-medium text-ink hover:bg-canvas hover:text-pandan transition-colors text-left"
              >
                <Stamp className="h-4 w-4 text-pandan shrink-0" aria-hidden="true" />
                <span className="truncate">Stamp Langsung</span>
              </button>
            </>
          ) : (
            OWNER_NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = ownerSubTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeOwnerSubTab(id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-colors text-left ${
                    isActive
                      ? 'bg-pandan text-ivory font-semibold shadow-soft'
                      : 'text-ink hover:bg-canvas hover:text-pandan'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-pandan'}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  {id === 'pelanggan' && (
                    <span
                      className={`text-xs font-sans font-semibold tabular-nums shrink-0 ${
                        isActive ? 'text-ivory/80' : 'text-muted'
                      }`}
                    >
                      {customerCount}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </nav>

        {/* Perpindahan halaman & kunci akses di bagian bawah */}
        <div className="mt-auto space-y-4 pt-4 border-t border-line/80">
          <button
            type="button"
            onClick={onLockStaff}
            className="flex w-full items-center justify-center gap-2 rounded-full border border-line bg-canvas px-3.5 py-2 text-xs font-semibold text-ink hover:border-sage hover:text-pandan transition-colors"
          >
            <Lock className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <span>Kunci & Keluar</span>
          </button>

          <nav aria-label="Pindah tampilan halaman" className="space-y-1">
            <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted/80">
              Pindah Rute
            </div>
            <button
              type="button"
              onClick={() => onSwitchRole('customer')}
              className="flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-2 text-xs font-medium text-muted hover:bg-canvas hover:text-ink transition-colors text-left"
            >
              <Store className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Halaman Customer</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchRole('kasir')}
              aria-current={role === 'kasir' ? 'page' : undefined}
              className={`flex w-full items-center justify-between gap-2 rounded-2xl px-3.5 py-2 text-xs font-medium transition-colors text-left ${
                role === 'kasir'
                  ? 'bg-pandan-soft text-pandan font-semibold'
                  : 'text-muted hover:bg-canvas hover:text-ink'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                {role === 'kasir' ? (
                  <ClipboardList className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>Layar Kasir</span>
              </span>
              {role === 'kasir' && pendingOrderCount > 0 && (
                <span className="tabular-nums font-semibold">{pendingOrderCount}</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onSwitchRole('owner')}
              aria-current={role === 'owner' ? 'page' : undefined}
              className={`flex w-full items-center gap-2.5 rounded-2xl px-3.5 py-2 text-xs font-medium transition-colors text-left ${
                role === 'owner'
                  ? 'bg-pandan-soft text-pandan font-semibold'
                  : 'text-muted hover:bg-canvas hover:text-ink'
              }`}
            >
              {role === 'owner' ? (
                <LayoutDashboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>Dasbor Owner</span>
            </button>
          </nav>

          <p className="px-3 text-[10px] font-medium uppercase tracking-[0.18em] text-muted/75">
            {namaWarkop}
          </p>
        </div>
      </div>
    </aside>
  );
}
