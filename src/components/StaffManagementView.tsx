import React, { useState } from 'react';
import { Copy, Edit3, KeyRound, Plus, Shield, Trash2, X } from 'lucide-react';
import type { SidebarRoute, StaffMember } from '../lib/types';
import { parseNumericInput } from '../lib/format';
import { createStaffCodeCredential } from '../lib/security';

interface StaffManagementViewProps {
  staff: StaffMember[];
  onSaveStaff: (payload: Omit<StaffMember, 'id' | 'createdAt'> & { id?: string }) => void;
  onDeleteStaff: (id: string) => void;
}

const ROUTE_OPTIONS: { id: SidebarRoute; label: string }[] = [
  { id: 'pos', label: 'Transaksi Penjualan' },
  { id: 'purchases', label: 'Pembelian Supplier' },
  { id: 'consignment', label: 'Titip Barang' },
  { id: 'mgmt_items', label: 'Barang / Jasa' },
  { id: 'mgmt_categories', label: 'Kategori' },
  { id: 'mgmt_stock', label: 'Stok Bahan' },
  { id: 'mgmt_opname', label: 'Stok Opname' },
  { id: 'mgmt_recipes', label: 'Resep' },
  { id: 'mgmt_bundles', label: 'Bundling' },
  { id: 'mgmt_promos', label: 'Promo %' },
  { id: 'mgmt_staff', label: 'Staf & Hak Akses' },
  { id: 'finance', label: 'Keuangan' },
  { id: 'shift', label: 'Shift' },
  { id: 'reports', label: 'Laporan' },
  { id: 'settings', label: 'Pengaturan' },
];

export const StaffManagementView: React.FC<StaffManagementViewProps> = ({
  staff,
  onSaveStaff,
  onDeleteStaff,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('Kasir');
  const [commissionStr, setCommissionStr] = useState('');
  const [allowed, setAllowed] = useState<SidebarRoute[]>(['pos', 'finance', 'shift']);
  const [active, setActive] = useState(true);
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [codeError, setCodeError] = useState('');
  const [oneTimeBanner, setOneTimeBanner] = useState<{ staffName: string; code: string } | null>(
    null
  );
  const [toast, setToast] = useState('');

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2500);
  };

  const openModal = (member?: StaffMember) => {
    setCodeError('');
    setAccessCodeInput('');
    if (member) {
      setEditing(member);
      setName(member.name);
      setRole(member.role);
      setCommissionStr('');
      setAllowed([...member.allowedRoutes]);
      setActive(member.active);
    } else {
      setEditing(null);
      setName('');
      setRole('Kasir');
      setCommissionStr('');
      setAllowed(['pos', 'finance', 'shift', 'consignment']);
      setActive(true);
    }
    setModalOpen(true);
  };

  const generateRandomCode = () => {
    const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    const arr = new Uint8Array(6);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < arr.length; i += 1) arr[i] = Math.floor(Math.random() * 256);
    }
    const generated = Array.from(arr)
      .map((n) => alphabet[n % alphabet.length])
      .join('');
    setAccessCodeInput(generated);
    setCodeError('');
  };

  const toggleRoute = (route: SidebarRoute) => {
    setAllowed((prev) =>
      prev.includes(route) ? prev.filter((r) => r !== route) : [...prev, route]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCodeError('');

    let nextSalt = editing?.accessCodeSalt;
    let nextHash = editing?.accessCodeHash;
    let nextCodeUpdatedAt = editing?.accessCodeUpdatedAt;
    let nextIsDemoCode = editing?.isDemoCode;
    const rawCode = accessCodeInput.trim();

    if (rawCode) {
      const cred = await createStaffCodeCredential(rawCode);
      if (!cred.ok || !cred.salt || !cred.hash) {
        setCodeError(cred.error || 'Kode akses tidak valid.');
        return;
      }
      nextSalt = cred.salt;
      nextHash = cred.hash;
      nextCodeUpdatedAt = new Date().toISOString();
      nextIsDemoCode = false;
    }

    const comm =
      commissionStr.trim() !== ''
        ? Math.min(50, parseNumericInput(commissionStr))
        : editing?.commissionPct || 0;

    onSaveStaff({
      id: editing?.id,
      name: name.trim(),
      role: role.trim() || 'Kasir',
      commissionPct: comm,
      allowedRoutes: allowed.length > 0 ? allowed : ['pos'],
      active,
      accessCodeSalt: nextSalt,
      accessCodeHash: nextHash,
      accessCodeUpdatedAt: nextCodeUpdatedAt,
      isDemoCode: nextIsDemoCode,
    });

    if (rawCode) {
      setOneTimeBanner({ staffName: name.trim(), code: rawCode });
    }
    setAccessCodeInput('');
    setModalOpen(false);
    flash(editing ? 'Data staf diperbarui.' : 'Staf baru ditambahkan.');
  };

  return (
    <div className="p-4 lg:p-6 space-y-4 max-w-5xl mx-auto pb-16">
      {toast && (
        <div className="fixed top-4 right-4 z-[80] bg-accent text-white px-4 py-2.5 rounded-xl text-[13px] font-semibold shadow-lg">
          {toast}
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold text-[#141715]">Manajemen Staf & Hak Akses Menu</h1>
          <p className="text-[13px] text-[#565E59]">
            Atur kode khusus login staf (disimpan sebagai hash), persentase komisi per transaksi, dan hak akses menu tiap staf.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="min-h-[40px] px-3.5 rounded-xl bg-accent text-white text-[13px] font-semibold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Staf</span>
        </button>
      </div>

      {oneTimeBanner && (
        <div className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
          <div className="min-w-0">
            <div className="font-bold text-[#166534]">
              Kode khusus staf "{oneTimeBanner.staffName}" siap dibagikan (tampil sekali)
            </div>
            <div className="text-[#166534]/90 mt-0.5">
              Berikan kode ini ke staf. Sistem hanya menyimpan hash terenkripsi, bukan teks polos.
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="px-3 py-1.5 rounded-lg bg-white border border-[#BBF7D0] font-mono font-bold text-[15px] tracking-widest text-[#141715]">
              {oneTimeBanner.code}
            </span>
            <button
              type="button"
              onClick={() => {
                if (navigator.clipboard) {
                  void navigator.clipboard.writeText(oneTimeBanner.code);
                  flash('Kode disalin ke clipboard.');
                }
              }}
              className="h-9 px-3 rounded-lg bg-accent text-white text-[12px] font-semibold flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" /> Salin
            </button>
            <button
              type="button"
              onClick={() => setOneTimeBanner(null)}
              className="h-9 w-9 rounded-lg border border-[#BBF7D0] flex items-center justify-center text-[#166534]"
              aria-label="Tutup banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-3">
        {staff.map((m) => {
          const hasCode = Boolean(m.accessCodeSalt && m.accessCodeHash);
          return (
            <div
              key={m.id}
              className="bg-white rounded-2xl border border-[#E4E6E2] p-4 flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2] flex items-center justify-center text-accent shrink-0 font-bold text-sm">
                    {m.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-[15px] text-[#141715] flex items-center gap-2 flex-wrap">
                      <span className="truncate">{m.name}</span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          m.active ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#EEF0EC] text-[#565E59]'
                        }`}
                      >
                        {m.active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>
                    <div className="text-[12px] text-[#565E59] tabular-nums">
                      {m.role} · Komisi <strong className="text-[#141715]">{m.commissionPct}%</strong>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openModal(m)}
                    className="w-9 h-9 rounded-lg border border-[#D4D8D1] flex items-center justify-center text-[#141715]"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteStaff(m.id);
                      flash('Staf dihapus.');
                    }}
                    className="w-9 h-9 rounded-lg border border-[#FECACA] flex items-center justify-center text-[#991B1B]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-lg border border-[#E4E6E2] bg-[#FAFBFA]">
                <span className="flex items-center gap-1.5 font-semibold text-[#565E59]">
                  <KeyRound className="w-3.5 h-3.5 text-accent" />
                  {hasCode ? (
                    <span className="text-[#166534] flex items-center gap-1.5 flex-wrap">
                      <span>Kode login aktif (ter-hash)</span>
                      {m.isDemoCode && (
                        <span className="px-1.5 py-0.5 rounded bg-[#EBF3EE] text-accent text-[10px] font-bold uppercase">
                          Mode Demo
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="text-[#92400E]">Kode login belum diatur</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => openModal(m)}
                  className="text-accent font-bold underline"
                >
                  {hasCode ? 'Reset Kode' : 'Buat Kode'}
                </button>
              </div>

              <div className="border-t border-[#F0F1EE] pt-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#565E59] mb-1.5">
                  <Shield className="w-3.5 h-3.5 text-accent" />
                  <span>Hak Akses Menu ({m.allowedRoutes.length})</span>
                </div>
                <div className="flex flex-wrap gap-1 text-[11px]">
                  {m.allowedRoutes.map((r) => (
                    <span
                      key={r}
                      className="px-2 py-0.5 rounded-md bg-[#F6F7F5] border border-[#E4E6E2] text-[#141715]"
                    >
                      {ROUTE_OPTIONS.find((o) => o.id === r)?.label || r}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-[70] bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white w-full sm:max-w-lg max-h-[92vh] rounded-t-2xl sm:rounded-2xl border border-[#E4E6E2] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E4E6E2] flex items-center justify-between">
              <h3 className="font-bold text-[16px]">
                {editing ? 'Edit Staf & Hak Akses' : 'Tambah Staf Baru'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-[#565E59]" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3 text-[13px]">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Nama Staf / Petugas</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="misal: Andi"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Jabatan</label>
                  <input
                    required
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="Kasir / Barista / Koki"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1]"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block font-semibold mb-1">Komisi Penjualan (%)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={50}
                    value={commissionStr}
                    onChange={(e) => setCommissionStr(e.target.value)}
                    placeholder="0"
                    className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] tabular-nums"
                  />
                  {editing && (
                    <span className="text-[11px] text-[#565E59]">
                      Saat ini: {editing.commissionPct}%
                    </span>
                  )}
                </div>
                <label className="flex items-center gap-2 h-10 px-3 rounded-xl border border-[#E4E6E2] bg-[#F6F7F5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => setActive(e.target.checked)}
                    className="w-4 h-4 accent-[#1B4332]"
                  />
                  <span className="font-medium">Staf Aktif</span>
                </label>
              </div>

              <div className="p-3 rounded-xl border border-[#E4E6E2] bg-[#F6F7F5] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-[12px] text-[#141715]">
                    {editing?.accessCodeHash
                      ? 'Reset Kode Khusus Staf (opsional)'
                      : 'Atur Kode Khusus Staf (4–20 huruf/angka)'}
                  </label>
                  <button
                    type="button"
                    onClick={generateRandomCode}
                    className="text-[11px] font-bold text-accent underline"
                  >
                    Buat Otomatis
                  </button>
                </div>
                <input
                  type="text"
                  autoComplete="off"
                  value={accessCodeInput}
                  onChange={(e) => setAccessCodeInput(e.target.value)}
                  placeholder={editing?.accessCodeHash ? 'Kosongkan jika tidak diganti' : 'Contoh: KSR2026'}
                  className="w-full h-10 px-3 rounded-xl border border-[#D4D8D1] bg-white font-mono tracking-wider font-semibold"
                />
                {codeError && (
                  <p className="text-[11px] font-semibold text-[#991B1B]">{codeError}</p>
                )}
                <p className="text-[11px] text-[#565E59]">
                  Kode diubah ke hash SHA-256 + salt saat disimpan sehingga teks polos tidak pernah tersimpan.
                </p>
              </div>

              <div className="pt-2 border-t border-[#E4E6E2]">
                <div className="font-bold mb-2">Hak Akses Menu (Centang yang diizinkan Owner)</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ROUTE_OPTIONS.map((opt) => (
                    <label
                      key={opt.id}
                      className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-[#E4E6E2] bg-[#FAFBFA] cursor-pointer text-[12px]"
                    >
                      <input
                        type="checkbox"
                        checked={allowed.includes(opt.id)}
                        onChange={() => toggleRoute(opt.id)}
                        className="w-4 h-4 accent-[#1B4332]"
                      />
                      <span className="truncate">{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-[#E4E6E2] flex gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex-1 min-h-[42px] rounded-xl border border-[#D4D8D1] font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[42px] rounded-xl bg-accent text-white font-bold"
              >
                Simpan Staf
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

