import type { TransactionType } from '../types';

export const EXPENSE_CATEGORIES = [
  'Housing',
  'Groceries',
  'Utilities',
  'Dining',
  'Transport',
  'Software',
  'Healthcare',
  'Shopping',
  'Entertainment',
  'Other',
] as const;

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Investments',
  'Bonus',
  'Refund',
  'Gift',
  'Other',
] as const;

export function formatCurrency(
  amount: number,
  currencyCode = 'USD',
  locale = 'en-US'
): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currencyCode,
    }).format(amount);
  } catch {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  }
}

export function formatSignedCurrency(
  amount: number,
  type: TransactionType,
  currencyCode = 'USD',
  locale = 'en-US'
): string {
  const formatted = formatCurrency(Math.abs(amount), currencyCode, locale);
  return type === 'income' ? `+${formatted}` : `-${formatted}`;
}

export function formatNetCurrency(
  amount: number,
  currencyCode = 'USD',
  locale = 'en-US'
): string {
  const formatted = formatCurrency(Math.abs(amount), currencyCode, locale);
  if (amount > 0) return `+${formatted}`;
  if (amount < 0) return `-${formatted}`;
  return formatted;
}

export function formatDisplayDate(isoDate: string, locale = 'en-US'): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return isoDate;
  }
  const [y, m, d] = parts;
  try {
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(y, m - 1, d));
  } catch {
    return isoDate;
  }
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string, locale = 'en-US'): string {
  const parts = monthKey.split('-').map(Number);
  if (parts.length !== 2 || parts.some(Number.isNaN)) {
    return monthKey;
  }
  try {
    return new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
    }).format(new Date(parts[0], parts[1] - 1, 1));
  } catch {
    return monthKey;
  }
}
