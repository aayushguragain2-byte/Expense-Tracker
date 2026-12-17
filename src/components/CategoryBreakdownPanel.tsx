import type { CategoryBreakdownItem } from '../types';
import { formatCurrency } from '../lib/format';

interface CategoryBreakdownPanelProps {
  items: CategoryBreakdownItem[];
  currencyCode: string;
  locale: string;
  onSelectCategory?: (category: string) => void;
  activeCategory?: string;
}

export function CategoryBreakdownPanel({
  items,
  currencyCode,
  locale,
  onSelectCategory,
  activeCategory,
}: CategoryBreakdownPanelProps) {
  const expenseItems = items.filter((item) => item.type === 'expense');

  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Spending by Category</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Click a category to filter transaction history
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums">
          {expenseItems.length} {expenseItems.length === 1 ? 'category' : 'categories'}
        </span>
      </div>

      {expenseItems.length === 0 ? (
        <div className="flex flex-1 items-center justify-center py-10 text-sm text-slate-400">
          No expense categories recorded yet.
        </div>
      ) : (
        <div className="mt-5 space-y-3.5">
          {expenseItems.slice(0, 6).map((item) => {
            const isActive = activeCategory === item.category;
            return (
              <button
                key={item.category}
                type="button"
                onClick={() =>
                  onSelectCategory?.(isActive ? 'all' : item.category)
                }
                className={`block w-full rounded-lg p-2 text-left transition-colors ${
                  isActive
                    ? 'bg-slate-100'
                    : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="truncate text-sm font-medium text-slate-900">
                      {item.category}
                    </span>
                    <span className="text-xs text-slate-400">
                      {item.count} {item.count === 1 ? 'entry' : 'entries'}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2.5 shrink-0 font-mono tabular-nums">
                    <span className="text-xs text-slate-500">
                      {item.percentage.toFixed(1)}%
                    </span>
                    <span className="text-sm font-medium text-slate-900">
                      {formatCurrency(item.total, currencyCode, locale)}
                    </span>
                  </div>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all ${
                      isActive ? 'bg-slate-900' : 'bg-teal-600'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(3, item.percentage))}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
