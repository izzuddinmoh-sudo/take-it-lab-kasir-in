import React, { useState } from 'react';
import {
  BarChart3,
  Boxes,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Handshake,
  Layers,
  Lock,
  LockOpen,
  LogOut,
  Package,
  Percent,
  Settings,
  ShoppingCart,
  Tag,
  Truck,
  Users,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react';
import type { SidebarRoute, UserMode } from '../lib/types';

interface SidebarNavProps {
  activeRoute: SidebarRoute;
  mode: UserMode;
  outletName: string;
  logoDataUrl?: string;
  cashierName: string;
  staffRoleLabel?: string;
  allowedRoutes?: SidebarRoute[];
  autoLockLabel: string | null;
  criticalStockCount: number;
  shiftReviewCount?: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (route: SidebarRoute) => void;
  onBlockedNavigate?: (label: string) => void;
  onLockOrUnlockOwner: () => void;
  onStaffLogout?: () => void;
}

const MGMT_ITEMS: {
  id: SidebarRoute;
  label: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'mgmt_items', label: 'Barang/Jasa', icon: Package },
  { id: 'mgmt_categories', label: 'Kategori', icon: Tag },
  { id: 'mgmt_stock', label: 'Stok Bahan', icon: Boxes },
  { id: 'mgmt_opname', label: 'Opname', icon: ClipboardCheck },
  { id: 'mgmt_recipes', label: 'Resep', icon: UtensilsCrossed },
  { id: 'mgmt_bundles', label: 'Bundling', icon: Layers },
  { id: 'mgmt_promos', label: 'Promo', icon: Percent },
  { id: 'mgmt_staff', label: 'Staf & Akses', icon: Users },
];

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeRoute,
  mode,
  outletName,
  logoDataUrl,
  cashierName,
  staffRoleLabel,
  allowedRoutes,
  autoLockLabel,
  criticalStockCount,
  shiftReviewCount = 0,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onBlockedNavigate,
  onLockOrUnlockOwner,
  onStaffLogout,
}) => {
  const isMgmtActive = activeRoute.startsWith('mgmt_');
  const [mgmtOpen, setMgmtOpen] = useState(true);
  const isStaffRestrictedView = mode !== 'owner' && Boolean(allowedRoutes);

  const hasAccess = (route: SidebarRoute, requiresOwner = false) => {
    if (mode === 'owner') return true;
    if (allowedRoutes) return allowedRoutes.includes(route);
    return !requiresOwner;
  };

  const handleSelect = (route: SidebarRoute, label: string, locked: boolean) => {
    if (locked) {
      onBlockedNavigate?.(label);
      return;
    }
    onNavigate(route);
    onCloseMobile();
  };

  const visibleMgmtItems = isStaffRestrictedView
    ? MGMT_ITEMS.filter((item) => hasAccess(item.id, true))
    : MGMT_ITEMS;

  const hasAnyMgmtAccess =
    mode === 'owner' || MGMT_ITEMS.some((item) => hasAccess(item.id, true));

  const renderPrimaryItem = (
    route: SidebarRoute,
    label: string,
    Icon: React.FC<{ className?: string }>,
    requiresOwner = false,
    badge?: number
  ) => {
    const active = activeRoute === route;
    const locked = mode !== 'owner' && !hasAccess(route, requiresOwner);
    // In staff login session, staff only see menus allowed by Owner
    if (isStaffRestrictedView && locked) return null;
    return (
      <button
        key={route}
        type="button"
        disabled={locked}
        aria-disabled={locked}
        title={locked ? 'Akses dibatasi oleh Owner' : label}
        onClick={() => handleSelect(route, label, locked)}
        className={`w-full min-h-[44px] flex items-center gap-2.5 px-3 rounded-xl text-left text-[13px] font-semibold transition-colors ${
          locked
            ? 'text-[#848C86] opacity-55 cursor-not-allowed hover:bg-transparent'
            : active
              ? 'bg-accent text-white'
              : 'text-[#141715] hover:bg-[#EEF0EC]'
        }`}
      >
        <Icon
          className={`w-4 h-4 shrink-0 ${
            locked ? 'text-[#9AA19C]' : active ? 'text-white' : 'text-[#565E59]'
          }`}
        />
        <span className="flex-1 truncate">{label}</span>
        {badge !== undefined && badge > 0 && !locked && (
          <span
            className={`px-1.5 py-0.5 text-[10px] font-bold rounded-md tabular-nums ${
              active ? 'bg-white/20 text-white' : 'bg-[#FEE2E2] text-[#991B1B]'
            }`}
          >
            {badge}
          </span>
        )}
        {locked && (
          <Lock
            aria-label="Akses dibatasi oleh Owner"
            className="w-3.5 h-3.5 shrink-0 text-[#848C86]"
          />
        )}
      </button>
    );
  };

  const navContent = (
    <div className="h-full flex flex-col bg-white border-r border-[#E4E6E2]">
      {/* Profile & Role Header */}
      <div className="px-4 py-4 border-b border-[#E4E6E2]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {logoDataUrl ? (
              <img
                src={logoDataUrl}
                alt={outletName}
                className="w-10 h-10 rounded-xl object-cover border border-[#E4E6E2] bg-white shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-xl bg-accent text-white flex items-center justify-center font-bold text-sm shrink-0">
                {outletName
                  .split(' ')
                  .slice(0, 2)
                  .map((w) => w[0])
                  .join('')
                  .toUpperCase() || 'TL'}
              </div>
            )}
            <div className="min-w-0">
              <div className="font-bold text-[14px] text-[#141715] truncate leading-tight">
                {outletName}
              </div>
              <div className="text-[11px] text-[#565E59] truncate mt-0.5">
                {mode === 'owner'
                  ? 'Mode Owner'
                  : `${staffRoleLabel || 'Petugas'} · ${cashierName}`}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden w-9 h-9 rounded-lg flex items-center justify-center text-[#565E59] hover:bg-[#EEF0EC]"
            aria-label="Tutup menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Owner Session Button */}
        <button
          type="button"
          onClick={() => {
            onLockOrUnlockOwner();
            onCloseMobile();
          }}
          className={`mt-3 w-full min-h-[40px] px-3 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-2 border transition-colors ${
            mode === 'owner'
              ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA] hover:bg-[#FEE2E2]'
              : 'bg-[#F6F7F5] text-[#141715] border-[#E4E6E2] hover:bg-[#EEF0EC]'
          }`}
        >
          {mode === 'owner' ? (
            <>
              <Lock className="w-3.5 h-3.5" />
              <span>Kunci / Keluar Owner</span>
            </>
          ) : (
            <>
              <LockOpen className="w-3.5 h-3.5 text-accent" />
              <span>Masuk Mode Owner</span>
            </>
          )}
        </button>

        {mode !== 'owner' && onStaffLogout && (
          <button
            type="button"
            onClick={() => {
              onStaffLogout();
              onCloseMobile();
            }}
            className="mt-1.5 w-full min-h-[36px] px-3 rounded-xl text-[12px] font-semibold flex items-center justify-center gap-1.5 border border-[#E4E6E2] bg-white text-[#565E59] hover:bg-[#F6F7F5]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar / Ganti Staf</span>
          </button>
        )}

        {mode === 'owner' && autoLockLabel && (
          <div className="mt-1.5 text-center text-[11px] text-[#565E59] tabular-nums">
            Kunci otomatis: {autoLockLabel}
          </div>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        {renderPrimaryItem('pos', 'Transaksi Penjualan', ShoppingCart, false)}
        {renderPrimaryItem('purchases', 'Pembelian Supplier', Truck, true)}
        {renderPrimaryItem('consignment', 'Titip Barang', Handshake, false)}

        {/* Manajemen Section */}
        {visibleMgmtItems.length > 0 && (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setMgmtOpen((prev) => !prev)}
              className={`w-full min-h-[40px] px-3 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider rounded-lg transition-colors ${
                isMgmtActive ? 'text-accent' : 'text-[#565E59] hover:bg-[#F6F7F5]'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <span>Manajemen</span>
                {!hasAnyMgmtAccess && <Lock className="w-3 h-3 text-[#848C86]" />}
              </span>
              {mgmtOpen ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>

            {mgmtOpen && (
              <div className="mt-1 space-y-0.5 pl-2 border-l border-[#E4E6E2] ml-3">
                {visibleMgmtItems.map(({ id, label, icon: Icon }) => {
                  const active = activeRoute === id;
                  const badge = id === 'mgmt_stock' ? criticalStockCount : undefined;
                  const locked = mode !== 'owner' && !hasAccess(id, true);
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={locked}
                      aria-disabled={locked}
                      title={locked ? 'Akses dibatasi oleh Owner' : label}
                      onClick={() => handleSelect(id, label, locked)}
                      className={`w-full min-h-[40px] flex items-center gap-2.5 px-2.5 rounded-lg text-left text-[13px] font-medium transition-colors ${
                        locked
                          ? 'text-[#848C86] opacity-55 cursor-not-allowed hover:bg-transparent'
                          : active
                            ? 'bg-accent text-white font-semibold'
                            : 'text-[#141715] hover:bg-[#EEF0EC]'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          locked ? 'text-[#9AA19C]' : active ? 'text-white' : 'text-[#565E59]'
                        }`}
                      />
                      <span className="flex-1 truncate">{label}</span>
                      {badge !== undefined && badge > 0 && !locked && (
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-bold rounded-md tabular-nums ${
                            active ? 'bg-white/20 text-white' : 'bg-[#FEE2E2] text-[#991B1B]'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                      {locked && (
                        <Lock
                          aria-label="Akses dibatasi oleh Owner"
                          className="w-3 h-3 shrink-0 text-[#848C86]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="pt-2 space-y-1 border-t border-[#E4E6E2] mt-2">
          {renderPrimaryItem('finance', 'Keuangan', Wallet, false)}
          {renderPrimaryItem(
            'shift',
            'Shift',
            Clock,
            false,
            shiftReviewCount
          )}
          {renderPrimaryItem('reports', 'Laporan', BarChart3, true)}
          {renderPrimaryItem('settings', 'Pengaturan', Settings, true)}
        </div>

        {isStaffRestrictedView && allowedRoutes && allowedRoutes.length < 15 && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-[#F6F7F5] text-[11px] text-[#565E59] flex items-center gap-1.5">
            <Lock className="w-3 h-3 shrink-0 text-[#848C86]" />
            <span>Menu lain dibatasi oleh Owner.</span>
          </div>
        )}
      </nav>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[238px] shrink-0 h-screen sticky top-0 z-30">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <button
            type="button"
            aria-label="Tutup navigasi"
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="relative w-[268px] max-w-[85vw] h-full shadow-2xl z-10">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
};

