export type TransactionType = 'income' | 'expense';

export type SortOrder = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  country_code: string;
  currency_code: string;
  locale: string;
  is_admin: boolean;
  is_active: boolean;
  created_at?: string;
}

export interface UserSettingsPayload {
  country_code: string;
  currency_code: string;
  locale: string;
}

export interface AdminUserSummary extends UserProfile {
  transaction_count: number;
}

export interface AdminStats {
  total_users: number;
  active_users: number;
  disabled_users: number;
  admin_users: number;
  total_transactions: number;
  currencies_in_use: Array<{
    currency_code: string;
    count: number;
  }>;
}

export interface Transaction {
  id: number;
  user_id: number;
  type: TransactionType;
  amount: number;
  currency_code: string;
  category: string;
  description: string;
  date: string;
  created_at: string;
  updated_at: string;
}

export interface TransactionPayload {
  type: TransactionType;
  amount: number;
  currency_code?: string;
  category: string;
  description: string;
  date: string;
}

export interface FinancialSummary {
  totalIncome: number;
  totalExpenses: number;
  netBalance: number;
  incomeCount: number;
  expenseCount: number;
  totalCount: number;
  savingsRate: number;
}

export interface CategoryBreakdownItem {
  category: string;
  type: TransactionType;
  total: number;
  count: number;
  percentage: number;
}

export interface MonthlyTrendItem {
  month: string;
  label: string;
  income: number;
  expenses: number;
}

export interface BudgetItem {
  id: number;
  user_id: number;
  category: string;
  monthly_limit: number;
  spent: number;
  remaining: number;
  percentage: number;
  status: 'healthy' | 'warning' | 'exceeded';
  month: string;
  updated_at: string;
}

export interface BudgetPayload {
  category: string;
  monthly_limit: number;
}

export interface TransactionsResponse {
  transactions: Transaction[];
  filteredSummary: FinancialSummary;
  overallSummary: FinancialSummary;
  categoryBreakdown: CategoryBreakdownItem[];
  monthlyTrend: MonthlyTrendItem[];
  categories: string[];
}
