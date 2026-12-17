import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Download,
  Globe,
  LayoutGrid,
  ListFilter,
  LogOut,
  Menu,
  PieChart,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Target,
  X,
} from 'lucide-react';
import type {
  BudgetItem,
  BudgetPayload,
  SortOrder,
  Transaction,
  TransactionPayload,
  TransactionsResponse,
  TransactionType,
  UserProfile,
} from './types';
import { apiFetch } from './lib/api';
import { COUNTRY_CURRENCY_OPTIONS } from './lib/currencies';
import {
  formatCurrency,
  formatMonthLabel,
  formatNetCurrency,
  getCurrentMonthKey,
} from './lib/format';
import { AdminPanel } from './components/AdminPanel';
import { AuthScreen } from './components/AuthScreen';
import { BudgetPanel } from './components/BudgetPanel';
import { CashFlowChart } from './components/CashFlowChart';
import { CategoryBreakdownPanel } from './components/CategoryBreakdownPanel';
import { TransactionModal } from './components/TransactionModal';
import { TransactionTable } from './components/TransactionTable';

type ActiveView = 'overview' | 'transactions' | 'budgets' | 'categories' | 'admin';

const EMPTY_RESPONSE: TransactionsResponse = {
  transactions: [],
  filteredSummary: {
    totalIncome: 0,
    totalExpenses: 0,
    netBalance: 0,
    incomeCount: 0,
    expenseCount: 0,
    totalCount: 0,
    savingsRate: 0,
  },
  overallSummary: {
    totalIncome: 0,
    totalExpenses: 0,
    netBalance: 0,
    incomeCount: 0,
    expenseCount: 0,
    totalCount: 0,
    savingsRate: 0,
  },
  categoryBreakdown: [],
  monthlyTrend: [],
  categories: [],
};

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);

  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('date_desc');

  const [data, setData] = useState<TransactionsResponse>(EMPTY_RESPONSE);
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isUpdatingSettings, setIsUpdatingSettings] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const currentMonth = getCurrentMonthKey();

  const checkSession = useCallback(async () => {
    setAuthChecking(true);
    try {
      const response = await apiFetch('/api/me');
      if (response.ok) {
        const body = await response.json();
        setUser(body.user as UserProfile);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setAuthChecking(false);
    }
  }, []);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const loadLedgerData = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const params = new URLSearchParams();
      if (typeFilter !== 'all') params.set('type', typeFilter);
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      if (monthFilter) params.set('month', monthFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (sortOrder !== 'date_desc') params.set('sort', sortOrder);

      const queryString = params.toString();
      const txUrl = queryString ? `/api/transactions?${queryString}` : '/api/transactions';
      const budgetUrl = `/api/budgets?month=${encodeURIComponent(currentMonth)}`;

      const [txResponse, budgetResponse] = await Promise.all([
        apiFetch(txUrl),
        apiFetch(budgetUrl),
      ]);

      if (txResponse.status === 401 || txResponse.status === 403 || budgetResponse.status === 401) {
        setUser(null);
        return;
      }

      if (!txResponse.ok) {
        const body = await txResponse.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to load transactions.');
      }

      const txJson = (await txResponse.json()) as TransactionsResponse;
      setData(txJson);

      if (budgetResponse.ok) {
        const budgetJson = (await budgetResponse.json()) as { budgets: BudgetItem[] };
        setBudgets(budgetJson.budgets);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to reach server.');
    } finally {
      setIsLoading(false);
    }
  }, [user, typeFilter, categoryFilter, monthFilter, searchQuery, sortOrder, currentMonth]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void loadLedgerData();
    }, searchQuery ? 180 : 0);

    return () => window.clearTimeout(timer);
  }, [user, loadLedgerData, searchQuery]);

  const handleAuthenticated = (authenticatedUser: UserProfile) => {
    setUser(authenticatedUser);
    setData(EMPTY_RESPONSE);
    setBudgets([]);
    setActiveView('overview');
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setData(EMPTY_RESPONSE);
      setBudgets([]);
      setActiveView('overview');
    }
  };

  const handleCountryChange = async (nextCountryCode: string) => {
    const selected = COUNTRY_CURRENCY_OPTIONS.find(
      (opt) => opt.country_code === nextCountryCode
    );
    if (!selected || !user) return;

    setIsUpdatingSettings(true);
    setErrorMessage(null);
    try {
      const response = await apiFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          country_code: selected.country_code,
          currency_code: selected.currency_code,
          locale: selected.locale,
        }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || 'Unable to save currency settings.');
      }
      const json = await response.json();
      setUser(json.user as UserProfile);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not update settings.');
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  const handleOpenAddModal = () => {
    setEditingTx(null);
    setModalOpen(true);
  };

  const handleOpenEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setModalOpen(true);
  };

  const handleSaveTransaction = async (
    payload: TransactionPayload,
    editingId?: number
  ) => {
    const isEdit = typeof editingId === 'number';
    const url = isEdit ? `/api/transactions/${editingId}` : '/api/transactions';
    const method = isEdit ? 'PUT' : 'POST';

    const response = await apiFetch(url, {
      method,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || 'Failed to save transaction.');
    }

    await loadLedgerData();
  };

  const handleDeleteTransaction = async (id: number) => {
    const response = await apiFetch(`/api/transactions/${id}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setErrorMessage(body.error || 'Failed to delete transaction.');
      return;
    }

    await loadLedgerData();
  };

  const handleSaveBudget = async (payload: BudgetPayload) => {
    const response = await apiFetch('/api/budgets', {
      method: 'POST',
      body: JSON.stringify({ ...payload, month: currentMonth }),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || 'Failed to save monthly budget.');
    }

    await loadLedgerData();
  };

  const handleDeleteBudget = async (id: number) => {
    const response = await apiFetch(`/api/budgets/${id}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setErrorMessage(body.error || 'Failed to delete monthly budget.');
      return;
    }

    await loadLedgerData();
  };

  const availableMonths = useMemo(() => {
    return [...data.monthlyTrend].reverse();
  }, [data.monthlyTrend]);

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const currencyCode = user.currency_code || 'USD';
  const locale = user.locale || 'en-US';

  const hasActiveFilters =
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    monthFilter !== '' ||
    searchQuery.trim() !== '';

  const resetFilters = () => {
    setTypeFilter('all');
    setCategoryFilter('all');
    setMonthFilter('');
    setSearchQuery('');
    setSortOrder('date_desc');
  };

  const handleDrillDownCategory = (category: string) => {
    setCategoryFilter(category);
    if (category !== 'all') {
      setActiveView('transactions');
    }
  };

  const summary = hasActiveFilters ? data.filteredSummary : data.overallSummary;
  const overviewTransactions = data.transactions.slice(0, 8);

  const viewTitle =
    activeView === 'overview'
      ? 'Overview'
      : activeView === 'transactions'
        ? 'Transactions'
        : activeView === 'budgets'
          ? 'Budgets'
          : activeView === 'admin'
            ? 'Admin Console'
            : 'Spending Breakdown';

  const navItems: Array<{ id: ActiveView; label: string; icon: typeof LayoutGrid }> = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'transactions', label: 'Transactions', icon: ListFilter },
    { id: 'budgets', label: 'Budgets', icon: Target },
    { id: 'categories', label: 'Categories', icon: PieChart },
    ...(user.is_admin ? [{ id: 'admin' as const, label: 'Admin', icon: ShieldCheck }] : []),
  ];

  const expenseCategories = data.categoryBreakdown.filter((c) => c.type === 'expense');
  const incomeCategories = data.categoryBreakdown.filter((c) => c.type === 'income');

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center border-b border-slate-200 px-6">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            ClearLedger
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-4" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-100 text-slate-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="space-y-3">
            <div className="text-xs">
              <div className="truncate font-medium text-slate-900">{user.username}</div>
              <div className="truncate text-slate-500">{user.email}</div>
            </div>
            <div className="flex items-baseline justify-between text-xs text-slate-500">
              <span>All-time entries</span>
              <span className="font-mono font-medium text-slate-900 tabular-nums">
                {data.overallSummary.totalCount}
              </span>
            </div>
            <a
              href="/api/export/csv"
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </a>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col border-r border-slate-200 bg-white">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
                ClearLedger
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-4">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveView(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="space-y-3 border-t border-slate-200 p-4">
              <div className="text-xs">
                <div className="truncate font-medium text-slate-900">{user.username}</div>
                <div className="truncate text-slate-500">{user.email}</div>
              </div>
              <a
                href="/api/export/csv"
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </a>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="font-semibold text-slate-900 lg:hidden whitespace-nowrap">
                ClearLedger
              </span>
              <span className="text-slate-300 lg:hidden" aria-hidden="true">/</span>
              <span className="hidden text-slate-400 lg:inline whitespace-nowrap">
                ClearLedger
              </span>
              <span className="hidden text-slate-300 lg:inline" aria-hidden="true">/</span>
              <h1 className="truncate text-sm font-semibold text-slate-900">
                {viewTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {user.is_admin && activeView !== 'admin' && (
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 md:inline-flex whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                <span>Admin</span>
              </button>
            )}

            <div className="hidden items-center gap-1.5 sm:flex">
              <Globe className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
              <select
                aria-label="Country and currency settings"
                value={user.country_code}
                disabled={isUpdatingSettings}
                onChange={(e) => void handleCountryChange(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none disabled:opacity-60"
              >
                {COUNTRY_CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt.country_code} value={opt.country_code}>
                    {opt.country_code} · {opt.currency_code}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleOpenAddModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add Transaction</span>
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Log out"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {/* Mobile Country & Currency Bar */}
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 sm:hidden">
            <span className="text-xs font-medium text-slate-600">Currency</span>
            <select
              aria-label="Mobile country and currency settings"
              value={user.country_code}
              disabled={isUpdatingSettings}
              onChange={(e) => void handleCountryChange(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
            >
              {COUNTRY_CURRENCY_OPTIONS.map((opt) => (
                <option key={opt.country_code} value={opt.country_code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={() => void loadLedgerData()}
                className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {activeView === 'admin' && user.is_admin ? (
            <AdminPanel currentUserId={user.id} />
          ) : (
            <>
              {/* KPI Summary Strip */}
              <section aria-label="Financial Summary" className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      {hasActiveFilters ? 'Filtered Income' : 'Total Income'}
                    </span>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {summary.incomeCount} {summary.incomeCount === 1 ? 'entry' : 'entries'}
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-emerald-700 tabular-nums">
                    {formatCurrency(summary.totalIncome, currencyCode, locale)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Recorded inflows across {summary.incomeCount} transactions
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      {hasActiveFilters ? 'Filtered Expenses' : 'Total Expenses'}
                    </span>
                    <span className="text-xs text-slate-400 tabular-nums">
                      {summary.expenseCount} {summary.expenseCount === 1 ? 'entry' : 'entries'}
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-rose-700 tabular-nums">
                    {formatCurrency(summary.totalExpenses, currencyCode, locale)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Recorded outflows across {summary.expenseCount} transactions
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      {hasActiveFilters ? 'Filtered Balance' : 'Net Balance'}
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">
                      {summary.netBalance >= 0 ? 'Surplus' : 'Deficit'}
                    </span>
                  </div>
                  <p
                    className={`mt-2 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
                      summary.netBalance >= 0 ? 'text-slate-900' : 'text-rose-700'
                    }`}
                  >
                    {formatNetCurrency(summary.netBalance, currencyCode, locale)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {summary.totalIncome > 0
                      ? `${summary.savingsRate.toFixed(1)}% net retention rate`
                      : 'Add income to calculate retention rate'}
                  </p>
                </div>
              </section>

              {activeView === 'overview' && (
                <div className="mt-6 space-y-6">
                  {hasActiveFilters && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-slate-900">Active filter:</span>
                        {monthFilter && <span>Month {formatMonthLabel(monthFilter, locale)}</span>}
                        {categoryFilter !== 'all' && <span>Category {categoryFilter}</span>}
                        {typeFilter !== 'all' && <span>Type {typeFilter}</span>}
                      </div>
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="font-medium text-slate-900 underline underline-offset-2 hover:text-slate-700"
                      >
                        Clear filter
                      </button>
                    </div>
                  )}

                  {/* 2-Column Analytical Split */}
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
                    <div className="lg:col-span-7">
                      <CashFlowChart
                        data={data.monthlyTrend}
                        currencyCode={currencyCode}
                        locale={locale}
                        selectedMonth={monthFilter}
                        onSelectMonth={(month) => setMonthFilter(month)}
                      />
                    </div>
                    <div className="lg:col-span-5">
                      <CategoryBreakdownPanel
                        items={data.categoryBreakdown}
                        currencyCode={currencyCode}
                        locale={locale}
                        activeCategory={categoryFilter}
                        onSelectCategory={handleDrillDownCategory}
                      />
                    </div>
                  </div>

                  {/* Monthly Budgets Snapshot */}
                  <section aria-label="Monthly Budgets Snapshot" className="rounded-xl border border-slate-200 bg-white p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">
                          Monthly Category Budgets
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {formatMonthLabel(currentMonth, locale)} spending vs. category limits
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveView('budgets')}
                        className="text-xs font-medium text-slate-700 underline underline-offset-4 hover:text-slate-900 whitespace-nowrap"
                      >
                        {budgets.length > 0 ? 'Manage budgets' : 'Set category budgets'}
                      </button>
                    </div>

                    {budgets.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-500">
                        No monthly budgets set yet. Open the Budgets tab to define category spending limits.
                      </div>
                    ) : (
                      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {budgets.map((budget) => {
                          const barColor =
                            budget.status === 'exceeded'
                              ? 'bg-rose-600'
                              : budget.status === 'warning'
                                ? 'bg-amber-500'
                                : 'bg-emerald-600';
                          const labelColor =
                            budget.status === 'exceeded'
                              ? 'text-rose-700'
                              : budget.status === 'warning'
                                ? 'text-amber-700'
                                : 'text-emerald-700';

                          return (
                            <div key={budget.id} className="space-y-2">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="truncate text-sm font-medium text-slate-900">
                                  {budget.category}
                                </span>
                                <span className={`font-mono text-xs font-medium tabular-nums ${labelColor}`}>
                                  {budget.percentage.toFixed(0)}%
                                </span>
                              </div>
                              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className={`h-full rounded-full transition-all ${barColor}`}
                                  style={{ width: `${Math.min(100, Math.max(2, budget.percentage))}%` }}
                                />
                              </div>
                              <div className="flex justify-between font-mono text-xs text-slate-500 tabular-nums">
                                <span>{formatCurrency(budget.spent, currencyCode, locale)}</span>
                                <span>of {formatCurrency(budget.monthly_limit, currencyCode, locale)}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Recent Transaction History */}
                  <section aria-label="Recent Transactions" className="space-y-3">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">
                          Recent Transactions
                        </h2>
                        <p className="text-xs text-slate-500">
                          Showing {overviewTransactions.length} of {data.transactions.length} matching entries
                        </p>
                      </div>
                      {data.transactions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveView('transactions')}
                          className="text-xs font-medium text-slate-700 underline underline-offset-4 transition-colors hover:text-slate-900 whitespace-nowrap"
                        >
                          View full history
                        </button>
                      )}
                    </div>

                    <TransactionTable
                      transactions={overviewTransactions}
                      currencyCode={currencyCode}
                      locale={locale}
                      isLoading={isLoading}
                      hasActiveFilters={hasActiveFilters}
                      onEdit={handleOpenEditModal}
                      onDelete={handleDeleteTransaction}
                      onAddFirst={handleOpenAddModal}
                      onResetFilters={resetFilters}
                    />
                  </section>
                </div>
              )}

              {activeView === 'transactions' && (
                <section aria-label="Transaction History" className="mt-6 space-y-4">
                  {/* Filter & Search Toolbar */}
                  <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
                      <div className="relative flex-1">
                        <Search
                          className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search descriptions or categories..."
                          aria-label="Search transactions"
                          className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                        />
                      </div>

                      <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 shrink-0">
                        {(['all', 'expense', 'income'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setTypeFilter(t)}
                            className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                              typeFilter === t
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <select
                        aria-label="Filter by category"
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
                      >
                        <option value="all">All categories</option>
                        {data.categories.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Filter by month"
                        value={monthFilter}
                        onChange={(e) => setMonthFilter(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
                      >
                        <option value="">All months</option>
                        {availableMonths.map((m) => (
                          <option key={m.month} value={m.month}>
                            {formatMonthLabel(m.month, locale)}
                          </option>
                        ))}
                      </select>

                      <select
                        aria-label="Sort transactions"
                        value={sortOrder}
                        onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
                      >
                        <option value="date_desc">Newest first</option>
                        <option value="date_asc">Oldest first</option>
                        <option value="amount_desc">Highest amount</option>
                        <option value="amount_asc">Lowest amount</option>
                      </select>

                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
                    <span className="tabular-nums">
                      {data.transactions.length}{' '}
                      {data.transactions.length === 1 ? 'transaction' : 'transactions'}
                    </span>
                    <span className="font-mono tabular-nums">
                      Net: {formatNetCurrency(data.filteredSummary.netBalance, currencyCode, locale)}
                    </span>
                  </div>

                  <TransactionTable
                    transactions={data.transactions}
                    currencyCode={currencyCode}
                    locale={locale}
                    isLoading={isLoading}
                    hasActiveFilters={hasActiveFilters}
                    onEdit={handleOpenEditModal}
                    onDelete={handleDeleteTransaction}
                    onAddFirst={handleOpenAddModal}
                    onResetFilters={resetFilters}
                  />
                </section>
              )}

              {activeView === 'budgets' && (
                <section aria-label="Monthly Category Budgets" className="mt-6">
                  <BudgetPanel
                    budgets={budgets}
                    categories={data.categories}
                    currencyCode={currencyCode}
                    locale={locale}
                    currentMonth={currentMonth}
                    onSaveBudget={handleSaveBudget}
                    onDeleteBudget={handleDeleteBudget}
                  />
                </section>
              )}

              {activeView === 'categories' && (
                <section aria-label="Category Breakdown" className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-white p-6">
                    <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">
                          Expense Categories
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Click any row to view matching expenses
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-rose-700 tabular-nums">
                        {formatCurrency(data.overallSummary.totalExpenses, currencyCode, locale)}
                      </span>
                    </div>

                    {expenseCategories.length === 0 ? (
                      <p className="py-10 text-center text-sm text-slate-400">
                        No expense categories recorded yet.
                      </p>
                    ) : (
                      <div className="mt-4 divide-y divide-slate-100">
                        {expenseCategories.map((cat) => (
                          <button
                            key={cat.category}
                            type="button"
                            onClick={() => {
                              setTypeFilter('expense');
                              handleDrillDownCategory(cat.category);
                            }}
                            className="flex w-full items-center justify-between gap-4 py-3 text-left transition-colors hover:bg-slate-50"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline gap-2">
                                <span className="truncate text-sm font-medium text-slate-900">
                                  {cat.category}
                                </span>
                                <span className="text-xs text-slate-400 tabular-nums">
                                  {cat.count} {cat.count === 1 ? 'entry' : 'entries'}
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-rose-600"
                                  style={{
                                    width: `${Math.min(100, Math.max(3, cat.percentage))}%`,
                                  }}
                                />
                              </div>
                            </div>
                            <div className="shrink-0 text-right font-mono tabular-nums">
                              <div className="text-sm font-medium text-slate-900">
                                {formatCurrency(cat.total, currencyCode, locale)}
                              </div>
                              <div className="text-xs text-slate-500">
                                {cat.percentage.toFixed(1)}%
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-6">
                    <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">
                          Income Categories
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Click any row to view matching inflows
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                        {formatCurrency(data.overallSummary.totalIncome, currencyCode, locale)}
                      </span>
                    </div>

                    {incomeCategories.length === 0 ? (
                      <p className="py-10 text-center text-sm text-slate-400">
                        No income categories recorded yet.
                      </p>
                    ) : (
                      <div className="mt-4 divide-y divide-slate-100">
                        {incomeCategories.map((cat) => (
                          <button
                            key={cat.category}
                            type="button"
                            onClick={() => {
                              setTypeFilter('income');
                              handleDrillDownCategory(cat.category);
                            }}
                            className="flex w-full items-center justify-between gap-4 py-3 text-left transition-colors hover:bg-slate-50"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline gap-2">
                                <span className="truncate text-sm font-medium text-slate-900">
                                  {cat.category}
                                </span>
                                <span className="text-xs text-slate-400 tabular-nums">
                                  {cat.count} {cat.count === 1 ? 'entry' : 'entries'}
                                </span>
                              </div>
                              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-emerald-600"
                                  style={{
                                    width: `${Math.min(100, Math.max(3, cat.percentage))}%`,
                                  }}
                                />
                              </div>
                            </div>
                            <div className="shrink-0 text-right font-mono tabular-nums">
                              <div className="text-sm font-medium text-slate-900">
                                {formatCurrency(cat.total, currencyCode, locale)}
                              </div>
                              <div className="text-xs text-slate-500">
                                {cat.percentage.toFixed(1)}%
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}
            </>
          )}
        </main>
      </div>

      <TransactionModal
        isOpen={modalOpen}
        editingTransaction={editingTx}
        currencyCode={currencyCode}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
        onSubmit={handleSaveTransaction}
      />
    </div>
  );
}
