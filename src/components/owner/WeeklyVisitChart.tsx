import { useMemo, useState } from 'react';
import type { DailyVisitPoint } from '../../utils/loyalty';

interface WeeklyVisitChartProps {
  data: DailyVisitPoint[];
}

export function WeeklyVisitChart({ data }: WeeklyVisitChartProps) {
  const [mode, setMode] = useState<'total' | 'rataRata'>('total');
  const [activeDayIndex, setActiveDayIndex] = useState<number | null>(null);

  const stats = useMemo(() => {
    const values = data.map((d) => (mode === 'total' ? d.total : d.rataRata));
    const maxVal = Math.max(...values, 1);
    const minVal = Math.min(...values);
    const sum = values.reduce((a, b) => a + b, 0);

    const busiest = data.reduce((best, cur) => (cur.total > best.total ? cur : best), data[0]);
    const quietest = data.reduce((low, cur) => (cur.total < low.total ? cur : low), data[0]);

    return { maxVal, minVal, sum, busiest, quietest };
  }, [data, mode]);

  const activePoint =
    activeDayIndex !== null ? data.find((d) => d.dayIndex === activeDayIndex) : null;

  const chartWidth = 560;
  const chartHeight = 210;
  const padTop = 26;
  const padBottom = 34;
  const padX = 18;
  const plotHeight = chartHeight - padTop - padBottom;
  const slotWidth = (chartWidth - padX * 2) / Math.max(1, data.length);
  const barWidth = Math.min(48, slotWidth * 0.56);

  return (
    <section className="rounded-3xl bg-surface p-5 sm:p-7 shadow-card space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-ink">
            Tren Kunjungan per Hari
          </h2>
          <p className="text-xs text-muted mt-0.5">
            {activePoint
              ? `${activePoint.labelPenuh}: ${
                  mode === 'total'
                    ? `${activePoint.total} kunjungan (4 minggu)`
                    : `rata-rata ${activePoint.rataRata} kunjungan/hari`
                }`
              : 'Membantu melihat hari paling ramai dan paling sepi dalam seminggu.'}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-full bg-subtle p-1 self-start shrink-0">
          <button
            type="button"
            onClick={() => setMode('total')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'total'
                ? 'bg-pandan text-ivory shadow-soft'
                : 'text-muted hover:text-ink'
            }`}
          >
            4 Minggu
          </button>
          <button
            type="button"
            onClick={() => setMode('rataRata')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'rataRata'
                ? 'bg-pandan text-ivory shadow-soft'
                : 'text-muted hover:text-ink'
            }`}
          >
            Rata-rata / Hari
          </button>
        </div>
      </div>

      {/* Grafik batang SVG responsif */}
      <div className="w-full overflow-x-auto no-scrollbar">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="w-full h-auto min-w-[280px] select-none"
          role="img"
          aria-label="Grafik tren kunjungan per hari dari Senin sampai Minggu"
        >
          {/* Garis bantu horizontal tipis */}
          {[0, 0.5, 1].map((ratio) => {
            const y = padTop + plotHeight * (1 - ratio);
            return (
              <line
                key={ratio}
                x1={padX}
                y1={y}
                x2={chartWidth - padX}
                y2={y}
                stroke="#e5e5e5"
                strokeWidth="1"
              />
            );
          })}

          {data.map((point, idx) => {
            const val = mode === 'total' ? point.total : point.rataRata;
            const isEmpty = stats.sum === 0;
            const barH = isEmpty ? 2 : Math.max(6, (val / stats.maxVal) * plotHeight);
            const x = padX + idx * slotWidth + (slotWidth - barWidth) / 2;
            const y = padTop + plotHeight - barH;
            const isBusiest = !isEmpty && point.dayIndex === stats.busiest.dayIndex;
            const isQuietest = !isEmpty && point.dayIndex === stats.quietest.dayIndex;
            const isActive = activeDayIndex === point.dayIndex;

            const fill = isEmpty
              ? '#e7d8c9'
              : isBusiest
              ? '#ea580c'
              : isQuietest
              ? '#e7c9b4'
              : isActive
              ? '#c2410c'
              : '#b08968';

            return (
              <g
                key={point.dayIndex}
                className="cursor-pointer"
                onMouseEnter={() => setActiveDayIndex(point.dayIndex)}
                onMouseLeave={() => setActiveDayIndex(null)}
                onClick={() =>
                  setActiveDayIndex((prev) =>
                    prev === point.dayIndex ? null : point.dayIndex
                  )
                }
                tabIndex={0}
                role="button"
                aria-label={`${point.labelPenuh}: ${val} kunjungan`}
                onFocus={() => setActiveDayIndex(point.dayIndex)}
                onBlur={() => setActiveDayIndex(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveDayIndex((prev) =>
                      prev === point.dayIndex ? null : point.dayIndex
                    );
                  }
                }}
              >
                {/* Area sentuh lebar */}
                <rect
                  x={padX + idx * slotWidth}
                  y={0}
                  width={slotWidth}
                  height={chartHeight}
                  fill="transparent"
                />
                {/* Label nilai di atas batang */}
                <text
                  x={x + barWidth / 2}
                  y={y - 8}
                  textAnchor="middle"
                  fontSize="12"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontWeight={isBusiest || isQuietest || isActive ? '600' : '400'}
                  fill={isEmpty ? '#a88e79' : isBusiest ? '#9a3412' : '#6e5243'}
                >
                  {val}
                </text>
                {/* Batang */}
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx={isEmpty ? '1' : '10'}
                  fill={fill}
                  className="transition-opacity duration-150"
                />
                {/* Label hari */}
                <text
                  x={x + barWidth / 2}
                  y={chartHeight - 10}
                  textAnchor="middle"
                  fontSize="12"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontWeight={isBusiest || isQuietest || isActive ? '600' : '500'}
                  fill={isBusiest || isQuietest || isActive ? '#2c1a12' : '#6e5243'}
                >
                  {point.labelSingkat}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Ringkasan baca cepat (tanpa pill/badge) */}
      <div className="pt-4 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-muted">
        <div>
          {stats.sum === 0 ? (
            <span>Belum ada data kunjungan tercatat.</span>
          ) : (
            <>
              <span className="font-semibold text-pandan">
                Paling ramai: {stats.busiest.labelPenuh} ({stats.busiest.total})
              </span>
              <span aria-hidden="true"> · </span>
              <span className="font-semibold text-aren">
                Paling sepi: {stats.quietest.labelPenuh} ({stats.quietest.total})
              </span>
            </>
          )}
        </div>
        <div>Otomatis bertambah saat kasir mencatat stamp baru.</div>
      </div>
    </section>
  );
}
