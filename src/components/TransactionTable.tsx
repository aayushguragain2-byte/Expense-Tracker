import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Pencil, Trash2 } from 'lucide-react';
import type { Transaction } from '../types';
import { formatDisplayDate, formatSignedCurrency } from '../lib/format';

interface TransactionTableProps {
  transactions: Transaction[];
  currencyCode: string;
  locale: string;
  isLoading: boolean;
  hasActiveFilters: boolean;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: number) => Promise<void>;
  onAddFirst: () => void;
  onResetFilters: () => void;
}

export function TransactionTable({
  transactions,
  currencyCode,
  locale,
  isLoading,
  hasActiveFilters,
  onEdit,
  onDelete,
  onAddFirst,
  onResetFilters,
}: TransactionTableProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleConfirmDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  if (isLoading && transactions.length === 0) {
    return (
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="divide-y divide-slate-100">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="flex h-12 items-center justify-between gap-4 px-5"
            >
              <div className="flex items-center gap-4">
                <div className="h-3.5 w-20 animate-pulse rounded bg-slate-200" />
                <div className="h-3.5 w-44 animate-pulse rounded bg-slate-200" />
              </div>
              <div className="h-3.5 w-20 animate-pulse rounded bg-slate-200" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (transactions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
        <h3 className="text-base font-semibold text-slate-900">
          {hasActiveFilters ? 'No matching transactions' : 'No transactions recorded yet'}
        </h3>
        <p className="mt-1.5 max-w-sm text-sm text-slate-500">
          {hasActiveFilters
            ? 'Try clearing your search or category filters to view your full transaction history.'
            : 'Add your first income or expense entry to start tracking balances, budgets, and categories.'}
        </p>
        <div className="mt-5">
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              Reset Filters
            </button>
          ) : (
            <button
              type="button"
              onClick={onAddFirst}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              Log First Transaction
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
              <th className="py-3 pr-3 pl-5 whitespace-nowrap">Date</th>
              <th className="px-3 py-3">Description</th>
              <th className="hidden px-3 py-3 sm:table-cell whitespace-nowrap">Category</th>
              <th className="hidden px-3 py-3 md:table-cell whitespace-nowrap">Type</th>
              <th className="px-3 py-3 text-right whitespace-nowrap">Amount</th>
              <th className="py-3 pr-5 pl-3 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {transactions.map((tx) => {
              const isIncome = tx.type === 'income';
              const isConfirming = confirmDeleteId === tx.id;
              const isDeleting = deletingId === tx.id;
              const rowCurrency = tx.currency_code || currencyCode;

              return (
                <tr
                  key={tx.id}
                  className="transition-colors hover:bg-slate-50/80"
                >
                  <td className="py-3 pr-3 pl-5 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    {formatDisplayDate(tx.date, locale)}
                  </td>
                  <td className="px-3 py-3">
                    <div className="font-medium text-slate-900">{tx.description}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 sm:hidden">
                      <span>{tx.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{isIncome ? 'Income' : 'Expense'}</span>
                    </div>
                  </td>
                  <td className="hidden px-3 py-3 text-slate-600 sm:table-cell whitespace-nowrap">
                    {tx.category}
                  </td>
                  <td className="hidden px-3 py-3 md:table-cell whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${
                        isIncome ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {isIncome ? (
                        <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {isIncome ? 'Income' : 'Expense'}
                    </span>
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                      isIncome ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {formatSignedCurrency(tx.amount, tx.type, rowCurrency, locale)}
                  </td>
                  <td className="py-3 pr-5 pl-3 text-right whitespace-nowrap">
                    {isConfirming ? (
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => handleConfirmDelete(tx.id)}
                          className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-rose-700 disabled:opacity-60"
                        >
                          {isDeleting ? 'Deleting...' : 'Delete'}
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          aria-label={`Edit ${tx.description}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(tx.id)}
                          aria-label={`Delete ${tx.description}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
