import React, { useEffect, useState } from 'react';
import { AlertTriangle, Sparkles, X } from 'lucide-react';
import type {
  ChannelPricingMap,
  Ingredient,
  MenuItem,
  OnlineChannel,
  OutletSettings,
  PromoRecord,
  TaxMode,
} from '../lib/types';
import {
  ONLINE_CHANNELS,
  calculateBundleNormalPrice,
  calculateEstimatedBuyerPrice,
  calculateItemHpp,
  calculateMarginPct,
  calculateMarkupPct,
  calculateOnlineDiffPct,
  calculateRecommendedPrice,
  defaultChannelPricing,
  formatRupiah,
  formatThousandsInput,
  getActivePromoForItem,
  parseCurrencyInput,
  parseNumericInput,
  resolveItemTaxMode,
} from '../lib/format';

interface PriceEditorModalProps {
  itemId: string | null;
  items: MenuItem[];
  ingredients: Ingredient[];
  promos: PromoRecord[];
  defaultTargetMarginPct: number;
  taxSettings: Pick<OutletSettings, 'taxEnabled' | 'taxInclusive' | 'taxRatePct' | 'taxName'>;
  onClose: () => void;
  onSave: (
    itemId: string,
    offlinePrice: number,
    channelPricing: ChannelPricingMap,
    taxMode: TaxMode,
    note?: string
  ) => { ok: boolean; error?: string };
}

const MARGIN_PRESETS = [50, 60, 65, 70];
const MARKUP_PRESETS = [15, 20, 25, 30];

export const PriceEditorModal: React.FC<PriceEditorModalProps> = ({
  itemId,
  items,
  ingredients,
  promos,
  defaultTargetMarginPct,
  taxSettings,
  onClose,
  onSave,
}) => {
  const item = itemId ? items.find((i) => i.id === itemId) : null;

  const [offlinePriceInput, setOfflinePriceInput] = useState('');
  const [targetMarginInput, setTargetMarginInput] = useState('');
  const [targetMarginActive, setTargetMarginActive] = useState(defaultTargetMarginPct || 65);
  const [taxMode, setTaxMode] = useState<TaxMode>('exempt');
  const [channels, setChannels] = useState<ChannelPricingMap>(defaultChannelPricing(20));
  const [onlineInputs, setOnlineInputs] = useState<
    Record<OnlineChannel, { markup: string; manual: string }>
  >({
    grabfood: { markup: '', manual: '' },
    gofood: { markup: '', manual: '' },
    shopeefood: { markup: '', manual: '' },
  });
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!itemId) return;
    setErrorMsg('');
    const found = items.find((i) => i.id === itemId);
    if (!found) {
      setErrorMsg('Item tidak ditemukan. Silakan muat ulang daftar menu.');
      return;
    }
    const basePricing = found.channel_pricing || defaultChannelPricing(20);
    setChannels({
      grabfood: { ...basePricing.grabfood },
      gofood: { ...basePricing.gofood },
      shopeefood: { ...basePricing.shopeefood },
    });
    setTaxMode(resolveItemTaxMode(found, taxSettings));
    setOfflinePriceInput('');
    setTargetMarginInput('');
    setTargetMarginActive(defaultTargetMarginPct || 65);
    setOnlineInputs({
      grabfood: { markup: '', manual: '' },
      gofood: { markup: '', manual: '' },
      shopeefood: { markup: '', manual: '' },
    });
  }, [itemId, items, defaultTargetMarginPct, taxSettings]);

  if (!itemId) return null;

  if (!item) {
    return (
      <div className="fixed inset-0 z-[70] bg-black/45 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-[#E4E6E2] w-full max-w-sm p-5 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-[15px] text-[#991B1B]">Gagal Membuka Editor Harga</h3>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#565E59] hover:bg-[#F6F7F5]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[13px] text-[#565E59] mb-4">
            {errorMsg || 'Data barang tidak ditemukan di daftar menu.'}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[42px] rounded-xl bg-[#1B4332] text-white font-semibold text-[13px]"
          >
            Tutup
          </button>
        </div>
      </div>
    );
  }

  const hpp = calculateItemHpp(item, items, ingredients);
  const parsedOffline = parseCurrencyInput(offlinePriceInput);
  const effectiveOffline = offlinePriceInput.trim() !== '' ? parsedOffline : item.sell_price;

  const effectiveTargetMargin =
    targetMarginInput.trim() !== ''
      ? Math.min(95, Math.max(5, parseNumericInput(targetMarginInput)))
      : targetMarginActive;
  const recommendedOffline = calculateRecommendedPrice(hpp, effectiveTargetMargin);

  const offlineProfit = effectiveOffline - hpp;
  const offlineMarginPct = calculateMarginPct(effectiveOffline, hpp);
  const offlineMarkupPct = calculateMarkupPct(effectiveOffline, hpp);
  const offlinePromo = getActivePromoForItem(item, 'offline', promos);
  const offlinePromoPrice = offlinePromo
    ? Math.round(effectiveOffline * (1 - offlinePromo.discountPct / 100))
    : effectiveOffline;

  const bundleNormalTotal =
    item.stock_type === 'bundle' ? calculateBundleNormalPrice(item, items, 'offline') : 0;

  const getEffectiveChannelPrice = (ch: OnlineChannel): number => {
    const rule = channels[ch];
    if (rule.mode === 'manual') {
      const typed = onlineInputs[ch].manual.trim();
      return typed !== '' ? parseCurrencyInput(typed) : rule.manualPrice || effectiveOffline;
    }
    const typedPct = onlineInputs[ch].markup.trim();
    const pct = typedPct !== '' ? parseNumericInput(typedPct) : rule.markupPct || 0;
    return Math.round(effectiveOffline * (1 + pct / 100));
  };

  const getEffectiveChannelMarkupPct = (ch: OnlineChannel): number => {
    const typedPct = onlineInputs[ch].markup.trim();
    return typedPct !== '' ? parseNumericInput(typedPct) : channels[ch].markupPct || 0;
  };

  const typeBadge =
    item.stock_type === 'finished'
      ? 'Barang Jadi'
      : item.stock_type === 'recipe'
        ? 'Menu Racikan'
        : 'Bundling';

  const handleApplyRecommendation = () => {
    if (recommendedOffline <= 0) {
      setErrorMsg('HPP item masih Rp 0. Isi restok/resep terlebih dahulu untuk rekomendasi.');
      return;
    }
    setErrorMsg('');
    setOfflinePriceInput(formatThousandsInput(String(recommendedOffline)));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (effectiveOffline <= 0) {
      setErrorMsg('Harga Offline harus lebih dari Rp 0.');
      return;
    }

    const finalPricing: ChannelPricingMap = {
      grabfood: {
        mode: channels.grabfood.mode,
        markupPct:
          onlineInputs.grabfood.markup.trim() !== ''
            ? parseNumericInput(onlineInputs.grabfood.markup)
            : channels.grabfood.markupPct,
        manualPrice:
          onlineInputs.grabfood.manual.trim() !== ''
            ? parseCurrencyInput(onlineInputs.grabfood.manual)
            : channels.grabfood.manualPrice > 0
              ? channels.grabfood.manualPrice
              : effectiveOffline,
      },
      gofood: {
        mode: channels.gofood.mode,
        markupPct:
          onlineInputs.gofood.markup.trim() !== ''
            ? parseNumericInput(onlineInputs.gofood.markup)
            : channels.gofood.markupPct,
        manualPrice:
          onlineInputs.gofood.manual.trim() !== ''
            ? parseCurrencyInput(onlineInputs.gofood.manual)
            : channels.gofood.manualPrice > 0
              ? channels.gofood.manualPrice
              : effectiveOffline,
      },
      shopeefood: {
        mode: channels.shopeefood.mode,
        markupPct:
          onlineInputs.shopeefood.markup.trim() !== ''
            ? parseNumericInput(onlineInputs.shopeefood.markup)
            : channels.shopeefood.markupPct,
        manualPrice:
          onlineInputs.shopeefood.manual.trim() !== ''
            ? parseCurrencyInput(onlineInputs.shopeefood.manual)
            : channels.shopeefood.manualPrice > 0
              ? channels.shopeefood.manualPrice
              : effectiveOffline,
      },
    };

    const res = onSave(item.id, Math.round(effectiveOffline), finalPricing, taxMode);
    if (!res.ok) {
      setErrorMsg(res.error || 'Gagal menyimpan perubahan harga.');
      return;
    }
    onClose();
  };

  const buyerEstimate = calculateEstimatedBuyerPrice(effectiveOffline, taxMode, taxSettings);

  return (
    <div className="fixed inset-0 z-[70] bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <form
        onSubmit={handleSave}
        className="bg-white w-full sm:max-w-xl max-h-[92vh] rounded-t-2xl sm:rounded-2xl border border-[#E4E6E2] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E4E6E2] flex items-start justify-between gap-3 bg-[#FAFBFA]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-[16px] text-[#141715] truncate">{item.name}</h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[#EEF0EC] text-[#1B4332]">
                {typeBadge}
              </span>
            </div>
            <div className="text-[12px] text-[#565E59] mt-1 tabular-nums flex items-center gap-3 flex-wrap">
              <span>
                HPP: <strong className="text-[#141715]">{formatRupiah(hpp)}</strong>
              </span>
              <span>
                Offline saat ini:{' '}
                <strong className="text-[#141715]">{formatRupiah(item.sell_price)}</strong>
              </span>
              {bundleNormalTotal > 0 && (
                <span>
                  Normal eceran: <strong className="text-[#141715]">{formatRupiah(bundleNormalTotal)}</strong>
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#565E59] hover:bg-[#EEF0EC] shrink-0"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[12px] font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Recommendation Calculator */}
          <div className="p-3.5 rounded-xl bg-[#F6F7F5] border border-[#E4E6E2]">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#141715]">
                <Sparkles className="w-3.5 h-3.5 text-[#1B4332]" />
                <span>Harga Jual Rekomendasi (dari HPP)</span>
              </div>
              <span className="text-[11px] font-semibold text-[#565E59] tabular-nums">
                Target Margin {effectiveTargetMargin}%
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 mb-3">
              {MARGIN_PRESETS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => {
                    setTargetMarginActive(pct);
                    setTargetMarginInput('');
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors ${
                    targetMarginInput.trim() === '' && targetMarginActive === pct
                      ? 'bg-[#1B4332] text-white border-[#1B4332]'
                      : 'bg-white text-[#141715] border-[#E4E6E2] hover:bg-[#EEF0EC]'
                  }`}
                >
                  {pct}%
                </button>
              ))}
              <div className="flex items-center gap-1 ml-auto">
                <input
                  type="number"
                  inputMode="decimal"
                  min={5}
                  max={95}
                  value={targetMarginInput}
                  onChange={(e) => setTargetMarginInput(e.target.value)}
                  placeholder="0"
                  className="w-16 h-8 px-2 text-right rounded-lg border border-[#D4D8D1] bg-white text-[12px] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1B4332]"
                />
                <span className="text-[11px] text-[#565E59]">% bebas</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 bg-white border border-[#E4E6E2] rounded-xl px-3 py-2.5">
              <div>
                <div className="text-[11px] text-[#565E59]">Rekomendasi Offline</div>
                <div className="text-[16px] font-bold text-[#1B4332] tabular-nums">
                  {formatRupiah(recommendedOffline)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleApplyRecommendation}
                className="min-h-[38px] px-3 rounded-lg bg-[#1B4332] text-white text-[12px] font-semibold hover:bg-[#143326]"
              >
                Terapkan Rekomendasi
              </button>
            </div>
          </div>

          {/* Offline Channel */}
          <div className="p-3.5 rounded-xl border border-[#E4E6E2] bg-white space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-bold text-[14px] text-[#141715]">Offline (Harga Asli Toko)</div>
                <div className="text-[11px] text-[#565E59] tabular-nums">
                  Saat ini: {formatRupiah(item.sell_price)} (kosongkan jika tidak diubah)
                </div>
              </div>
              <span
                className={`text-[12px] font-bold tabular-nums px-2 py-0.5 rounded-md ${
                  offlineProfit < 0
                    ? 'bg-[#FEE2E2] text-[#991B1B]'
                    : offlineMarginPct < 30
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#DCFCE7] text-[#166534]'
                }`}
              >
                {offlineProfit < 0 ? 'RUGI' : `Margin ${offlineMarginPct.toFixed(1)}%`}
              </span>
            </div>

            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-[#565E59]">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={offlinePriceInput}
                onChange={(e) => setOfflinePriceInput(formatThousandsInput(e.target.value))}
                placeholder="0"
                className="w-full h-11 pl-10 pr-3 rounded-xl border border-[#D4D8D1] text-[15px] font-bold text-[#141715] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1B4332]"
              />
            </div>

            <div className="flex items-center justify-between text-[12px] tabular-nums pt-0.5">
              <span className={offlineProfit < 0 ? 'text-[#991B1B] font-semibold' : 'text-[#166534] font-semibold'}>
                {offlineProfit < 0 ? 'Rugi ' : 'Untung '}
                {formatRupiah(Math.abs(offlineProfit))} / unit
              </span>
              <span className="text-[#565E59]">Markup HPP: {offlineMarkupPct.toFixed(0)}%</span>
            </div>

            {offlinePromo && (
              <div
                className={`mt-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 ${
                  offlinePromoPrice < hpp
                    ? 'bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]'
                    : 'bg-[#F6F7F5] text-[#565E59]'
                }`}
              >
                {offlinePromoPrice < hpp && <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                <span>
                  Promo aktif {offlinePromo.code} (-{offlinePromo.discountPct}%):{' '}
                  <strong>{formatRupiah(offlinePromoPrice)}</strong>
                  {offlinePromoPrice < hpp ? ' (Di bawah HPP!)' : ''}
                </span>
              </div>
            )}
          </div>

          {/* Per-Item Tax Mode (Never alters HPP) */}
          <div className="p-3.5 rounded-xl border border-[#E4E6E2] bg-[#FAFBFA] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="font-bold text-[13px] text-[#141715]">
                Opsi Pajak Item ({taxSettings.taxName || 'Pajak'} {taxSettings.taxRatePct}%)
              </div>
              <span className="text-[11px] text-[#565E59]">Tidak mengubah HPP</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'exempt', label: 'Bebas Pajak' },
                  { id: 'inclusive', label: 'Inklusif' },
                  { id: 'exclusive', label: 'Eksklusif' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTaxMode(opt.id)}
                  className={`min-h-[38px] px-2 rounded-lg text-[12px] font-semibold border transition-colors ${
                    taxMode === opt.id
                      ? 'bg-accent text-white border-accent'
                      : 'bg-white text-[#141715] border-[#D4D8D1] hover:bg-[#EEF0EC]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-[#E4E6E2] px-3 py-2 text-[12px] tabular-nums">
              <div>
                <div className="text-[11px] text-[#565E59]">Estimasi Harga Pembeli (Offline)</div>
                <div className="text-[11px] text-[#7A827D]">{buyerEstimate.note}</div>
              </div>
              <div className="font-bold text-[14px] text-[#141715] shrink-0">
                {formatRupiah(buyerEstimate.buyerPrice)}
              </div>
            </div>
          </div>

          {/* 3 Online Channels */}
          {ONLINE_CHANNELS.map(({ id: ch, label }) => {
            const rule = channels[ch];
            const finalPrice = getEffectiveChannelPrice(ch);
            const profit = finalPrice - hpp;
            const marginPct = calculateMarginPct(finalPrice, hpp);
            const markupHppPct = calculateMarkupPct(finalPrice, hpp);
            const diffOfflinePct = calculateOnlineDiffPct(finalPrice, effectiveOffline);
            const activePromo = getActivePromoForItem(item, ch, promos);
            const promoPrice = activePromo
              ? Math.round(finalPrice * (1 - activePromo.discountPct / 100))
              : finalPrice;

            return (
              <div
                key={ch}
                className="p-3.5 rounded-xl border border-[#E4E6E2] bg-white space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <div className="font-bold text-[14px] text-[#141715]">{label}</div>
                    <div className="text-[12px] font-bold text-[#1B4332] tabular-nums">
                      Harga Aktif: {formatRupiah(finalPrice)}{' '}
                      <span className="font-medium text-[#565E59]">
                        ({diffOfflinePct >= 0 ? '+' : ''}
                        {diffOfflinePct.toFixed(1)}% vs Offline)
                      </span>
                    </div>
                  </div>
                  <div className="flex rounded-lg border border-[#E4E6E2] p-0.5 bg-[#F6F7F5]">
                    <button
                      type="button"
                      onClick={() =>
                        setChannels((prev) => ({
                          ...prev,
                          [ch]: { ...prev[ch], mode: 'markup_pct' },
                        }))
                      }
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                        rule.mode === 'markup_pct'
                          ? 'bg-white text-[#141715] shadow-xs'
                          : 'text-[#565E59]'
                      }`}
                    >
                      Markup %
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setChannels((prev) => ({
                          ...prev,
                          [ch]: {
                            ...prev[ch],
                            mode: 'manual',
                            manualPrice:
                              prev[ch].manualPrice > 0 ? prev[ch].manualPrice : finalPrice,
                          },
                        }))
                      }
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                        rule.mode === 'manual'
                          ? 'bg-white text-[#141715] shadow-xs'
                          : 'text-[#565E59]'
                      }`}
                    >
                      Manual
                    </button>
                  </div>
                </div>

                {rule.mode === 'markup_pct' ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {MARKUP_PRESETS.map((pct) => {
                        const active =
                          onlineInputs[ch].markup.trim() === '' && rule.markupPct === pct;
                        return (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => {
                              setChannels((prev) => ({
                                ...prev,
                                [ch]: { ...prev[ch], markupPct: pct },
                              }));
                              setOnlineInputs((prev) => ({
                                ...prev,
                                [ch]: { ...prev[ch], markup: '' },
                              }));
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                              active
                                ? 'bg-[#1B4332] text-white border-[#1B4332]'
                                : 'bg-white text-[#141715] border-[#E4E6E2]'
                            }`}
                          >
                            +{pct}%
                          </button>
                        );
                      })}
                      <div className="flex items-center gap-1 ml-auto">
                        <span className="text-[11px] text-[#565E59]">Markup aktif {getEffectiveChannelMarkupPct(ch)}%</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          value={onlineInputs[ch].markup}
                          onChange={(e) =>
                            setOnlineInputs((prev) => ({
                              ...prev,
                              [ch]: { ...prev[ch], markup: e.target.value },
                            }))
                          }
                          placeholder="0"
                          className="w-16 h-8 px-2 text-right rounded-lg border border-[#D4D8D1] text-[12px] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1B4332]"
                        />
                        <span className="text-[11px] text-[#565E59]">%</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-[#565E59]">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={onlineInputs[ch].manual}
                        onChange={(e) =>
                          setOnlineInputs((prev) => ({
                            ...prev,
                            [ch]: { ...prev[ch], manual: formatThousandsInput(e.target.value) },
                          }))
                        }
                        placeholder="0"
                        className="w-full h-10 pl-10 pr-3 rounded-xl border border-[#D4D8D1] text-[14px] font-bold text-[#141715] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1B4332]"
                      />
                    </div>
                    <div className="text-[11px] text-[#565E59] mt-1 tabular-nums">
                      Manual saat ini: {formatRupiah(rule.manualPrice || finalPrice)} (kosongkan jika tidak diubah)
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between text-[12px] tabular-nums border-t border-[#F0F1EE] pt-2">
                  <span
                    className={
                      profit < 0 ? 'text-[#991B1B] font-semibold' : 'text-[#166534] font-semibold'
                    }
                  >
                    {profit < 0 ? 'Rugi ' : 'Untung '}
                    {formatRupiah(Math.abs(profit))}
                  </span>
                  <span className="text-[#565E59]">
                    Margin {marginPct.toFixed(1)}% · Markup HPP {markupHppPct.toFixed(0)}%
                  </span>
                </div>

                {activePromo && promoPrice < hpp && (
                  <div className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Promo {activePromo.code} (-{activePromo.discountPct}%) menghasilkan{' '}
                      {formatRupiah(promoPrice)} (di bawah HPP!)
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#E4E6E2] bg-[#FAFBFA] flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-xl border border-[#D4D8D1] bg-white text-[#141715] font-semibold text-[13px] hover:bg-[#F6F7F5]"
          >
            Batal
          </button>
          <button
            type="submit"
            className="flex-[1.6] min-h-[44px] rounded-xl bg-[#1B4332] text-white font-bold text-[13px] hover:bg-[#143326]"
          >
            Simpan Harga 4 Channel
          </button>
        </div>
      </form>
    </div>
  );
};
