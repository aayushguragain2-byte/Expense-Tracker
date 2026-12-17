import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { BudgetItem, BudgetPayload } from '../types';
import { EXPENSE_CATEGORIES, formatCurrency, formatMonthLabel } from '../lib/format';

interface BudgetPanelProps {
  budgets: BudgetItem[];
  categories: string[];
  currencyCode: string;
  locale: string;
  currentMonth: string;
  onSaveBudget: (payload: BudgetPayload) => Promise<void>;
  onDeleteBudget: (id: number) => Promise<void>;
}

export function BudgetPanel({
  budgets,
  categories,
  currencyCode,
  locale,
  currentMonth,
  onSaveBudget,
  onDeleteBudget,
}: BudgetPanelProps) {
  const availableCategories = Array.from(
    new Set([...EXPENSE_CATEGORIES, ...categories])
  );

  const [categorySelect, setCategorySelect] = useState<string>(availableCategories[0] ?? 'Groceries');
  const [customCategory, setCustomCategory] = useState('');
  const [monthlyLimit, setMonthlyLimit] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const resolvedCategory =
      categorySelect === '__custom__' ? customCategory.trim() : categorySelect.trim();
    if (!resolvedCategory) {
      setError('Select or enter a category.');
      return;
    }

    const parsedLimit = Number(monthlyLimit);
    if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
      setError('Monthly limit must be greater than 0.');
      return;
    }

    setIsSaving(true);
    try {
      await onSaveBudget({
        category: resolvedCategory,
        monthly_limit: Math.round(parsedLimit * 100) / 100,
      });
      setMonthlyLimit('');
      setCustomCategory('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save budget.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Set Monthly Category Budget
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Define spending limits for {formatMonthLabel(currentMonth, locale)}
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500">
            Currency: {currencyCode}
          </span>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end"
        >
          <div className={categorySelect === '__custom__' ? 'sm:col-span-4' : 'sm:col-span-5'}>
            <label
              htmlFor="budget-category"
              className="block text-xs font-medium text-slate-700"
            >
              Category
            </label>
            <select
              id="budget-category"
              value={categorySelect}
              onChange={(e) => setCategorySelect(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            >
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
              <option value="__custom__">Custom category...</option>
            </select>
          </div>

          {categorySelect === '__custom__' && (
            <div className="sm:col-span-3">
              <label
                htmlFor="budget-custom-category"
                className="block text-xs font-medium text-slate-700"
              >
                Custom Name
              </label>
              <input
                id="budget-custom-category"
                type="text"
                maxLength={60}
                required
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="e.g. Travel"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          )}

          <div className={categorySelect === '__custom__' ? 'sm:col-span-3' : 'sm:col-span-4'}>
            <label
              htmlFor="budget-limit"
              className="block text-xs font-medium text-slate-700"
            >
              Monthly Limit ({currencyCode})
            </label>
            <input
              id="budget-limit"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={monthlyLimit}
              onChange={(e) => setMonthlyLimit(e.target.value)}
              placeholder="500.00"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className={categorySelect === '__custom__' ? 'sm:col-span-2' : 'sm:col-span-3'}>
            <button
              type="submit"
              disabled={isSaving}
              className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
            >
              {isSaving ? 'Saving...' : 'Save Budget'}
            </button>
          </div>
        </form>

        {error && (
          <p role="alert" className="mt-3 text-xs text-rose-700">
            {error}
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Monthly Category Progress
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Current month spending compared against your category limits
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {budgets.length} {budgets.length === 1 ? 'budget' : 'budgets'}
          </span>
        </div>

        {budgets.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-slate-900">No monthly budgets configured</p>
            <p className="mt-1 text-xs text-slate-500">
              Add a spending limit above to track green, yellow, and red budget thresholds.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {budgets.map((budget) => {
              const barColor =
                budget.status === 'exceeded'
                  ? 'bg-rose-600'
                  : budget.status === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-emerald-600';

              const statusTextColor =
                budget.status === 'exceeded'
                  ? 'text-rose-700'
                  : budget.status === 'warning'
                    ? 'text-amber-700'
                    : 'text-emerald-700';

              const statusLabel =
                budget.status === 'exceeded'
                  ? 'Over budget'
                  : budget.status === 'warning'
                    ? 'Near limit'
                    : 'Within budget';

              return (
                <div
                  key={budget.id}
                  className="border-b border-slate-100 pb-4 last:border-b-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-sm font-semibold text-slate-900">
                        {budget.category}
                      </span>
                      <span className={`text-xs font-medium ${statusTextColor}`}>
                        {budget.percentage.toFixed(0)}% · {statusLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-slate-600 tabular-nums">
                        {formatCurrency(budget.spent, currencyCode, locale)} /{' '}
                        {formatCurrency(budget.monthly_limit, currencyCode, locale)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void onDeleteBudget(budget.id)}
                        aria-label={`Remove ${budget.category} budget`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${Math.min(100, Math.max(2, budget.percentage))}%` }}
                    />
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                    <span>
                      {budget.remaining >= 0
                        ? `${formatCurrency(budget.remaining, currencyCode, locale)} remaining`
                        : `${formatCurrency(Math.abs(budget.remaining), currencyCode, locale)} over limit`}
                    </span>
                    <span>{formatMonthLabel(budget.month, locale)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
