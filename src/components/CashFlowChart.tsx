import { useState } from 'react';
import type { MonthlyTrendItem } from '../types';
import { formatCurrency } from '../lib/format';

interface CashFlowChartProps {
  data: MonthlyTrendItem[];
  currencyCode: string;
  locale: string;
  onSelectMonth?: (month: string) => void;
  selectedMonth?: string;
}

export function CashFlowChart({
  data,
  currencyCode,
  locale,
  onSelectMonth,
  selectedMonth,
}: CashFlowChartProps) {
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  if (data.length === 0) {
    return (
      <div className="flex h-full min-h-[280px] flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Monthly Cash Flow</h3>
          <p className="mt-1 text-xs text-slate-500">Income vs. expenses across recent months</p>
        </div>
        <div className="flex flex-1 items-center justify-center py-10 text-sm text-slate-400">
          Add transactions to visualize monthly income and spending trends.
        </div>
      </div>
    );
  }

  const maxValue = Math.max(
    100,
    ...data.flatMap((d) => [d.income, d.expenses])
  );
  const niceMax = Math.ceil(maxValue / 500) * 500 || 500;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(niceMax * ratio));

  const formatAxisTick = (val: number) => {
    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: currencyCode,
        notation: val >= 1000 ? 'compact' : 'standard',
        maximumFractionDigits: 1,
      }).format(val);
    } catch {
      return String(val);
    }
  };

  const chartHeight = 200;
  const chartWidth = 520;
  const leftPad = 62;
  const rightPad = 16;
  const topPad = 16;
  const bottomPad = 28;
  const innerHeight = chartHeight - topPad - bottomPad;
  const innerWidth = chartWidth - leftPad - rightPad;

  const groupWidth = innerWidth / data.length;
  const barWidth = Math.min(22, Math.max(10, groupWidth * 0.28));
  const barGap = 4;

  const activeItem =
    data.find((d) => d.month === hoveredMonth) ?? data[data.length - 1];

  return (
    <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Monthly Cash Flow</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Click a month column to filter the ledger
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
            <span>Income</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-rose-600" aria-hidden="true" />
            <span>Expenses</span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3 border-b border-slate-100 pb-3 text-xs">
        <span className="font-medium text-slate-700">{activeItem.label}</span>
        <div className="flex items-center gap-4 font-mono tabular-nums">
          <span className="text-emerald-700">
            In: {formatCurrency(activeItem.income, currencyCode, locale)}
          </span>
          <span className="text-rose-700">
            Out: {formatCurrency(activeItem.expenses, currencyCode, locale)}
          </span>
        </div>
      </div>

      <div className="mt-4 w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="h-52 w-full min-w-[360px]"
          role="img"
          aria-label="Bar chart comparing monthly income and expenses"
        >
          {ticks.map((tickVal) => {
            const y = topPad + innerHeight - (tickVal / niceMax) * innerHeight;
            return (
              <g key={tickVal}>
                <line
                  x1={leftPad}
                  x2={chartWidth - rightPad}
                  y1={y}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray={tickVal === 0 ? undefined : '3 3'}
                  strokeWidth={1}
                />
                <text
                  x={leftPad - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[10px]"
                >
                  {formatAxisTick(tickVal)}
                </text>
              </g>
            );
          })}

          {data.map((item, idx) => {
            const centerX = leftPad + groupWidth * idx + groupWidth / 2;
            const incomeHeight = (item.income / niceMax) * innerHeight;
            const expenseHeight = (item.expenses / niceMax) * innerHeight;
            const isSelected = selectedMonth === item.month;
            const isHovered = hoveredMonth === item.month;

            return (
              <g
                key={item.month}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredMonth(item.month)}
                onMouseLeave={() => setHoveredMonth(null)}
                onClick={() => onSelectMonth?.(isSelected ? '' : item.month)}
              >
                {(isHovered || isSelected) && (
                  <rect
                    x={centerX - groupWidth * 0.42}
                    y={topPad}
                    width={groupWidth * 0.84}
                    height={innerHeight}
                    rx={6}
                    fill={isSelected ? '#f1f5f9' : '#f8fafc'}
                  />
                )}

                <rect
                  x={centerX - barWidth - barGap / 2}
                  y={topPad + innerHeight - incomeHeight}
                  width={barWidth}
                  height={Math.max(2, incomeHeight)}
                  rx={3}
                  fill="#16a34a"
                  opacity={hoveredMonth && !isHovered ? 0.55 : 1}
                />

                <rect
                  x={centerX + barGap / 2}
                  y={topPad + innerHeight - expenseHeight}
                  width={barWidth}
                  height={Math.max(2, expenseHeight)}
                  rx={3}
                  fill="#dc2626"
                  opacity={hoveredMonth && !isHovered ? 0.55 : 1}
                />

                <text
                  x={centerX}
                  y={chartHeight - 8}
                  textAnchor="middle"
                  className={`text-[11px] ${
                    isSelected
                      ? 'fill-slate-900 font-semibold'
                      : 'fill-slate-500 font-normal'
                  }`}
                >
                  {item.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
