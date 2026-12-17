import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Transaction, TransactionPayload, TransactionType } from '../types';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  getTodayIsoDate,
} from '../lib/format';

interface TransactionModalProps {
  isOpen: boolean;
  editingTransaction: Transaction | null;
  currencyCode: string;
  onClose: () => void;
  onSubmit: (payload: TransactionPayload, editingId?: number) => Promise<void>;
}

export function TransactionModal({
  isOpen,
  editingTransaction,
  currencyCode,
  onClose,
  onSubmit,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [categorySelect, setCategorySelect] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const presetCategories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  useEffect(() => {
    if (!isOpen) return;

    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmount(editingTransaction.amount.toFixed(2));
      const presets: readonly string[] =
        editingTransaction.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      if (presets.includes(editingTransaction.category)) {
        setCategorySelect(editingTransaction.category);
        setCustomCategory('');
      } else {
        setCategorySelect('__custom__');
        setCustomCategory(editingTransaction.category);
      }
      setDescription(editingTransaction.description);
      setDate(editingTransaction.date);
    } else {
      setType('expense');
      setAmount('');
      setCategorySelect(EXPENSE_CATEGORIES[0]);
      setCustomCategory('');
      setDescription('');
      setDate(getTodayIsoDate());
    }
    setError(null);
    setIsSaving(false);
  }, [isOpen, editingTransaction]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) {
    return null;
  }

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    const nextPresets: readonly string[] =
      nextType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    if (categorySelect !== '__custom__' && !nextPresets.includes(categorySelect)) {
      setCategorySelect(nextPresets[0]);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter an amount greater than 0.');
      return;
    }

    const resolvedCategory =
      categorySelect === '__custom__' ? customCategory.trim() : categorySelect.trim();
    if (!resolvedCategory) {
      setError('Please select or enter a category.');
      return;
    }

    const trimmedDescription = description.trim();
    if (!trimmedDescription) {
      setError('Please enter a short description.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Please enter a valid date.');
      return;
    }

    setIsSaving(true);
    try {
      await onSubmit(
        {
          type,
          amount: Math.round(parsedAmount * 100) / 100,
          currency_code: editingTransaction?.currency_code || currencyCode,
          category: resolvedCategory,
          description: trimmedDescription,
          date,
        },
        editingTransaction?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save transaction.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      onClick={() => {
        if (!isSaving) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="transaction-modal-title"
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2
              id="transaction-modal-title"
              className="text-lg font-semibold text-slate-900"
            >
              {editingTransaction ? 'Edit Transaction' : 'Add Transaction'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {editingTransaction
                ? 'Update the details and save changes to SQLite.'
                : `Record a new income or expense entry (${currencyCode}).`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close modal"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
          <div>
            <span className="block text-xs font-medium text-slate-700">Type</span>
            <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => handleTypeSwitch('expense')}
                className={`rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  type === 'expense'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Expense
              </button>
              <button
                type="button"
                onClick={() => handleTypeSwitch('income')}
                className={`rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  type === 'income'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Income
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="tx-amount"
                className="block text-xs font-medium text-slate-700"
              >
                Amount ({editingTransaction?.currency_code || currencyCode})
              </label>
              <input
                id="tx-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="tx-date"
                className="block text-xs font-medium text-slate-700"
              >
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="tx-category"
              className="block text-xs font-medium text-slate-700"
            >
              Category
            </label>
            <select
              id="tx-category"
              value={categorySelect}
              onChange={(e) => setCategorySelect(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 transition-colors focus:border-slate-900 focus:outline-none"
            >
              {presetCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
              <option value="__custom__">Custom category...</option>
            </select>
          </div>

          {categorySelect === '__custom__' && (
            <div>
              <label
                htmlFor="tx-custom-category"
                className="block text-xs font-medium text-slate-700"
              >
                Custom Category Name
              </label>
              <input
                id="tx-custom-category"
                type="text"
                maxLength={60}
                required
                placeholder="e.g. Subscriptions, Childcare"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 transition-colors focus:border-slate-900 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="tx-description"
              className="block text-xs font-medium text-slate-700"
            >
              Description
            </label>
            <input
              id="tx-description"
              type="text"
              maxLength={200}
              required
              placeholder="e.g. Trader Joe's groceries or Client invoice #104"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 transition-colors focus:border-slate-900 focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
            >
              {isSaving
                ? 'Saving...'
                : editingTransaction
                  ? 'Save Changes'
                  : 'Add Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
