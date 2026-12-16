import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import type {
  AdminStats,
  AdminUserSummary,
  BudgetItem,
  CategoryBreakdownItem,
  FinancialSummary,
  MonthlyTrendItem,
  SortOrder,
  Transaction,
  TransactionPayload,
  TransactionType,
  UserProfile,
  UserSettingsPayload,
} from '../src/types.ts';

const DB_PATH = path.resolve(process.cwd(), 'expenses.db');

export const db = new DatabaseSync(DB_PATH);

interface RawUserRow {
  id: number;
  username: string;
  email: string;
  hashed_password: string;
  country_code: string;
  currency_code: string;
  locale: string;
  is_admin: number;
  is_active: number;
  created_at: string;
}

export interface UserRecord extends UserProfile {
  hashed_password: string;
}

function mapUserRow(row: Omit<RawUserRow, 'hashed_password'>): UserProfile {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    country_code: row.country_code,
    currency_code: row.currency_code,
    locale: row.locale,
    is_admin: Boolean(row.is_admin),
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
  };
}

function getColumnNames(tableName: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name));
}

function initAndMigrateSchema(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      hashed_password TEXT NOT NULL,
      country_code TEXT NOT NULL DEFAULT 'US',
      currency_code TEXT NOT NULL DEFAULT 'USD',
      locale TEXT NOT NULL DEFAULT 'en-US',
      is_admin INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
      amount REAL NOT NULL CHECK(amount > 0),
      currency_code TEXT NOT NULL DEFAULT 'USD',
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      category TEXT NOT NULL,
      monthly_limit REAL NOT NULL CHECK(monthly_limit > 0),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(user_id, category)
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const userCols = getColumnNames('users');
  if (!userCols.has('is_admin')) {
    db.exec(`ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;`);
  }
  if (!userCols.has('is_active')) {
    db.exec(`ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;`);
  }

  const txCols = getColumnNames('transactions');
  if (!txCols.has('user_id')) {
    db.exec(`ALTER TABLE transactions ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;`);
  }
  if (!txCols.has('currency_code')) {
    db.exec(`ALTER TABLE transactions ADD COLUMN currency_code TEXT NOT NULL DEFAULT 'USD';`);
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions(user_id, date DESC);
    CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);
    CREATE INDEX IF NOT EXISTS idx_transactions_category ON transactions(category);
    CREATE INDEX IF NOT EXISTS idx_budgets_user_category ON budgets(user_id, category);
  `);
}

initAndMigrateSchema();

export function promoteAdminByEmailIfPresent(email: string): void {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return;
  db.prepare(`UPDATE users SET is_admin = 1 WHERE lower(email) = lower(?)`).run(normalizedEmail);
}

export function promoteUserToAdminById(userId: number): UserProfile | null {
  db.prepare(`UPDATE users SET is_admin = 1 WHERE id = ?`).run(userId);
  return findUserById(userId);
}

export function bootstrapAdminAccount(params: {
  email: string;
  username: string;
  hashedPassword: string;
  forcePassword: boolean;
  countryCode?: string;
  currencyCode?: string;
  locale?: string;
}): void {
  const normalizedEmail = params.email.trim().toLowerCase();
  const existingByEmail = db
    .prepare(`SELECT id FROM users WHERE lower(email) = lower(?)`)
    .get(normalizedEmail) as { id: number } | undefined;

  if (existingByEmail) {
    if (params.forcePassword) {
      db.prepare(
        `UPDATE users SET is_admin = 1, is_active = 1, hashed_password = ? WHERE id = ?`
      ).run(params.hashedPassword, existingByEmail.id);
    } else {
      db.prepare(`UPDATE users SET is_admin = 1, is_active = 1 WHERE id = ?`).run(
        existingByEmail.id
      );
    }
    return;
  }

  let candidateUsername = params.username.trim();
  const existingByUsername = db
    .prepare(`SELECT id FROM users WHERE lower(username) = lower(?)`)
    .get(candidateUsername) as { id: number } | undefined;
  if (existingByUsername) {
    candidateUsername = `${candidateUsername}_admin`;
  }

  db.prepare(
    `INSERT INTO users (username, email, hashed_password, country_code, currency_code, locale, is_admin, is_active)
     VALUES (?, ?, ?, ?, ?, ?, 1, 1)`
  ).run(
    candidateUsername,
    normalizedEmail,
    params.hashedPassword,
    params.countryCode ?? 'NP',
    params.currencyCode ?? 'NPR',
    params.locale ?? 'en-NP'
  );
}

export function createUser(params: {
  username: string;
  email: string;
  hashedPassword: string;
  countryCode: string;
  currencyCode: string;
  locale: string;
  isAdmin?: boolean;
}): UserProfile {
  const result = db
    .prepare(
      `INSERT INTO users (username, email, hashed_password, country_code, currency_code, locale, is_admin, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      params.username,
      params.email,
      params.hashedPassword,
      params.countryCode,
      params.currencyCode,
      params.locale,
      params.isAdmin ? 1 : 0
    );

  const userId = Number(result.lastInsertRowid);

  const userCount = db.prepare(`SELECT COUNT(*) AS count FROM users`).get() as { count: number };
  if (userCount.count === 1) {
    db.prepare(`UPDATE transactions SET user_id = ? WHERE user_id IS NULL`).run(userId);
  }

  return findUserById(userId)!;
}

export function findUserByIdentifier(identifier: string): UserRecord | null {
  const row = db
    .prepare(
      `SELECT id, username, email, hashed_password, country_code, currency_code, locale, is_admin, is_active, created_at
       FROM users
       WHERE lower(email) = lower(?) OR lower(username) = lower(?)`
    )
    .get(identifier, identifier) as unknown as RawUserRow | undefined;

  if (!row) return null;
  return {
    ...mapUserRow(row),
    hashed_password: row.hashed_password,
  };
}

export function findUserByEmailOrUsername(email: string, username: string): UserRecord | null {
  const row = db
    .prepare(
      `SELECT id, username, email, hashed_password, country_code, currency_code, locale, is_admin, is_active, created_at
       FROM users
       WHERE lower(email) = lower(?) OR lower(username) = lower(?)`
    )
    .get(email, username) as unknown as RawUserRow | undefined;

  if (!row) return null;
  return {
    ...mapUserRow(row),
    hashed_password: row.hashed_password,
  };
}

export function findUserById(id: number): UserProfile | null {
  const row = db
    .prepare(
      `SELECT id, username, email, country_code, currency_code, locale, is_admin, is_active, created_at
       FROM users
       WHERE id = ?`
    )
    .get(id) as unknown as Omit<RawUserRow, 'hashed_password'> | undefined;

  return row ? mapUserRow(row) : null;
}

export function updateUserSettings(userId: number, settings: UserSettingsPayload): UserProfile | null {
  const result = db
    .prepare(
      `UPDATE users
       SET country_code = ?, currency_code = ?, locale = ?
       WHERE id = ?`
    )
    .run(settings.country_code, settings.currency_code, settings.locale, userId);

  if (result.changes === 0) {
    return null;
  }

  return findUserById(userId);
}

export function getAdminStats(): AdminStats {
  const userCounts = db
    .prepare(
      `SELECT
         COUNT(*) AS total_users,
         COALESCE(SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END), 0) AS active_users,
         COALESCE(SUM(CASE WHEN is_active = 0 THEN 1 ELSE 0 END), 0) AS disabled_users,
         COALESCE(SUM(CASE WHEN is_admin = 1 THEN 1 ELSE 0 END), 0) AS admin_users
       FROM users`
    )
    .get() as {
    total_users: number;
    active_users: number;
    disabled_users: number;
    admin_users: number;
  };

  const txCount = db
    .prepare(`SELECT COUNT(*) AS total_transactions FROM transactions`)
    .get() as { total_transactions: number };

  const currencyRows = db
    .prepare(
      `SELECT currency_code, COUNT(*) AS count
       FROM users
       GROUP BY currency_code
       ORDER BY count DESC, currency_code ASC`
    )
    .all() as Array<{ currency_code: string; count: number }>;

  return {
    total_users: userCounts.total_users,
    active_users: userCounts.active_users,
    disabled_users: userCounts.disabled_users,
    admin_users: userCounts.admin_users,
    total_transactions: txCount.total_transactions,
    currencies_in_use: currencyRows,
  };
}

export function listAllUsersForAdmin(): AdminUserSummary[] {
  const rows = db
    .prepare(
      `SELECT
         u.id,
         u.username,
         u.email,
         u.country_code,
         u.currency_code,
         u.locale,
         u.is_admin,
         u.is_active,
         u.created_at,
         COUNT(t.id) AS transaction_count
       FROM users u
       LEFT JOIN transactions t ON t.user_id = u.id
       GROUP BY u.id
       ORDER BY u.id ASC`
    )
    .all() as Array<Omit<RawUserRow, 'hashed_password'> & { transaction_count: number }>;

  return rows.map((row) => ({
    ...mapUserRow(row),
    transaction_count: row.transaction_count,
  }));
}

export function updateUserFlagsByAdmin(
  userId: number,
  updates: { is_active?: boolean; is_admin?: boolean }
): AdminUserSummary | null {
  const setClauses: string[] = [];
  const params: Array<number> = [];

  if (typeof updates.is_active === 'boolean') {
    setClauses.push('is_active = ?');
    params.push(updates.is_active ? 1 : 0);
  }
  if (typeof updates.is_admin === 'boolean') {
    setClauses.push('is_admin = ?');
    params.push(updates.is_admin ? 1 : 0);
  }

  if (setClauses.length === 0) {
    return null;
  }

  params.push(userId);
  const result = db
    .prepare(`UPDATE users SET ${setClauses.join(', ')} WHERE id = ?`)
    .run(...params);

  if (result.changes === 0) {
    return null;
  }

  const row = db
    .prepare(
      `SELECT
         u.id,
         u.username,
         u.email,
         u.country_code,
         u.currency_code,
         u.locale,
         u.is_admin,
         u.is_active,
         u.created_at,
         COUNT(t.id) AS transaction_count
       FROM users u
       LEFT JOIN transactions t ON t.user_id = u.id
       WHERE u.id = ?
       GROUP BY u.id`
    )
    .get(userId) as (Omit<RawUserRow, 'hashed_password'> & { transaction_count: number }) | undefined;

  return row ? { ...mapUserRow(row), transaction_count: row.transaction_count } : null;
}

const SORT_CLAUSE_MAP: Record<SortOrder, string> = {
  date_desc: 'date DESC, id DESC',
  date_asc: 'date ASC, id ASC',
  amount_desc: 'amount DESC, date DESC',
  amount_asc: 'amount ASC, date ASC',
};

export interface TransactionQueryFilters {
  type?: 'all' | TransactionType;
  category?: string;
  search?: string;
  month?: string;
  sort?: SortOrder;
}

function buildSummaryFromRows(rows: Transaction[]): FinancialSummary {
  let totalIncome = 0;
  let totalExpenses = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const row of rows) {
    if (row.type === 'income') {
      totalIncome += row.amount;
      incomeCount += 1;
    } else {
      totalExpenses += row.amount;
      expenseCount += 1;
    }
  }

  totalIncome = Math.round(totalIncome * 100) / 100;
  totalExpenses = Math.round(totalExpenses * 100) / 100;
  const netBalance = Math.round((totalIncome - totalExpenses) * 100) / 100;
  const savingsRate =
    totalIncome > 0 ? Math.round(((totalIncome - totalExpenses) / totalIncome) * 1000) / 10 : 0;

  return {
    totalIncome,
    totalExpenses,
    netBalance,
    incomeCount,
    expenseCount,
    totalCount: rows.length,
    savingsRate,
  };
}

export function queryTransactions(userId: number, filters: TransactionQueryFilters) {
  const conditions: string[] = ['user_id = ?'];
  const params: Array<string | number> = [userId];

  if (filters.type && (filters.type === 'income' || filters.type === 'expense')) {
    conditions.push('type = ?');
    params.push(filters.type);
  }

  if (filters.category && filters.category !== 'all') {
    conditions.push('category = ?');
    params.push(filters.category);
  }

  if (filters.month && /^\d{4}-\d{2}$/.test(filters.month)) {
    conditions.push('substr(date, 1, 7) = ?');
    params.push(filters.month);
  }

  if (filters.search && filters.search.trim().length > 0) {
    const pattern = `%${filters.search.trim()}%`;
    conditions.push('(description LIKE ? OR category LIKE ?)');
    params.push(pattern, pattern);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const orderBy = SORT_CLAUSE_MAP[filters.sort ?? 'date_desc'] ?? SORT_CLAUSE_MAP.date_desc;

  const transactions = db
    .prepare(
      `SELECT id, user_id, type, amount, currency_code, category, description, date, created_at, updated_at
       FROM transactions
       ${whereClause}
       ORDER BY ${orderBy}`
    )
    .all(...params) as unknown as Transaction[];

  const allTransactions = db
    .prepare(
      `SELECT id, user_id, type, amount, currency_code, category, description, date, created_at, updated_at
       FROM transactions
       WHERE user_id = ?
       ORDER BY date DESC, id DESC`
    )
    .all(userId) as unknown as Transaction[];

  const filteredSummary = buildSummaryFromRows(transactions);
  const overallSummary = buildSummaryFromRows(allTransactions);

  const categoryTotals = new Map<
    string,
    { category: string; type: TransactionType; total: number; count: number }
  >();
  let breakdownTotalExpenses = 0;

  for (const row of allTransactions) {
    if (filters.month && /^\d{4}-\d{2}$/.test(filters.month) && row.date.slice(0, 7) !== filters.month) {
      continue;
    }
    const key = `${row.type}:${row.category}`;
    const existing = categoryTotals.get(key);
    if (existing) {
      existing.total = Math.round((existing.total + row.amount) * 100) / 100;
      existing.count += 1;
    } else {
      categoryTotals.set(key, {
        category: row.category,
        type: row.type,
        total: Math.round(row.amount * 100) / 100,
        count: 1,
      });
    }
    if (row.type === 'expense') {
      breakdownTotalExpenses += row.amount;
    }
  }

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(categoryTotals.values())
    .map((item) => {
      const denom = item.type === 'expense' ? breakdownTotalExpenses : overallSummary.totalIncome;
      const percentage = denom > 0 ? Math.round((item.total / denom) * 1000) / 10 : 0;
      return {
        ...item,
        percentage,
      };
    })
    .sort((a, b) => b.total - a.total);

  const monthMap = new Map<string, { income: number; expenses: number }>();
  for (const row of allTransactions) {
    const monthKey = row.date.slice(0, 7);
    const entry = monthMap.get(monthKey) ?? { income: 0, expenses: 0 };
    if (row.type === 'income') {
      entry.income = Math.round((entry.income + row.amount) * 100) / 100;
    } else {
      entry.expenses = Math.round((entry.expenses + row.amount) * 100) / 100;
    }
    monthMap.set(monthKey, entry);
  }

  const monthFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', year: '2-digit' });
  const monthlyTrend: MonthlyTrendItem[] = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-6)
    .map(([month, totals]) => {
      const [y, m] = month.split('-').map(Number);
      const label = monthFormatter.format(new Date(y, m - 1, 1));
      return {
        month,
        label,
        income: totals.income,
        expenses: totals.expenses,
      };
    });

  const categoryRows = db
    .prepare(`SELECT DISTINCT category FROM transactions WHERE user_id = ? ORDER BY category ASC`)
    .all(userId) as Array<{ category: string }>;

  return {
    transactions,
    filteredSummary,
    overallSummary,
    categoryBreakdown,
    monthlyTrend,
    categories: categoryRows.map((r) => r.category),
  };
}

export function createTransaction(
  userId: number,
  currencyCode: string,
  payload: TransactionPayload
): Transaction {
  const resolvedCurrency = payload.currency_code || currencyCode;
  const result = db
    .prepare(
      `INSERT INTO transactions (user_id, type, amount, currency_code, category, description, date)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      payload.type,
      payload.amount,
      resolvedCurrency,
      payload.category,
      payload.description,
      payload.date
    );

  return db
    .prepare(
      `SELECT id, user_id, type, amount, currency_code, category, description, date, created_at, updated_at
       FROM transactions WHERE id = ? AND user_id = ?`
    )
    .get(Number(result.lastInsertRowid), userId) as unknown as Transaction;
}

export function updateTransaction(
  userId: number,
  id: number,
  currencyCode: string,
  payload: TransactionPayload
): Transaction | null {
  const resolvedCurrency = payload.currency_code || currencyCode;
  const result = db
    .prepare(
      `UPDATE transactions
       SET type = ?, amount = ?, currency_code = ?, category = ?, description = ?, date = ?, updated_at = datetime('now')
       WHERE id = ? AND user_id = ?`
    )
    .run(
      payload.type,
      payload.amount,
      resolvedCurrency,
      payload.category,
      payload.description,
      payload.date,
      id,
      userId
    );

  if (result.changes === 0) {
    return null;
  }

  return db
    .prepare(
      `SELECT id, user_id, type, amount, currency_code, category, description, date, created_at, updated_at
       FROM transactions WHERE id = ? AND user_id = ?`
    )
    .get(id, userId) as unknown as Transaction;
}

export function deleteTransaction(userId: number, id: number): boolean {
  const result = db
    .prepare(`DELETE FROM transactions WHERE id = ? AND user_id = ?`)
    .run(id, userId);
  return result.changes > 0;
}

export function getBudgetsWithSpending(userId: number, targetMonth?: string): BudgetItem[] {
  const now = new Date();
  const currentMonth =
    targetMonth && /^\d{4}-\d{2}$/.test(targetMonth)
      ? targetMonth
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const budgetRows = db
    .prepare(
      `SELECT id, user_id, category, monthly_limit, updated_at
       FROM budgets
       WHERE user_id = ?
       ORDER BY category ASC`
    )
    .all(userId) as Array<{
    id: number;
    user_id: number;
    category: string;
    monthly_limit: number;
    updated_at: string;
  }>;

  const spendingRows = db
    .prepare(
      `SELECT category, COALESCE(SUM(amount), 0) AS total_spent
       FROM transactions
       WHERE user_id = ? AND type = 'expense' AND substr(date, 1, 7) = ?
       GROUP BY category`
    )
    .all(userId, currentMonth) as Array<{ category: string; total_spent: number }>;

  const spendingMap = new Map<string, number>();
  for (const row of spendingRows) {
    spendingMap.set(row.category.toLowerCase(), Math.round(row.total_spent * 100) / 100);
  }

  return budgetRows.map((b) => {
    const spent = spendingMap.get(b.category.toLowerCase()) ?? 0;
    const remaining = Math.round((b.monthly_limit - spent) * 100) / 100;
    const percentage = b.monthly_limit > 0 ? Math.round((spent / b.monthly_limit) * 1000) / 10 : 0;
    const status: 'healthy' | 'warning' | 'exceeded' =
      percentage >= 100 ? 'exceeded' : percentage >= 75 ? 'warning' : 'healthy';

    return {
      id: b.id,
      user_id: b.user_id,
      category: b.category,
      monthly_limit: b.monthly_limit,
      spent,
      remaining,
      percentage,
      status,
      month: currentMonth,
      updated_at: b.updated_at,
    };
  });
}

export function upsertBudget(
  userId: number,
  category: string,
  monthlyLimit: number,
  targetMonth?: string
): BudgetItem {
  db.prepare(
    `INSERT INTO budgets (user_id, category, monthly_limit, updated_at)
     VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, category)
     DO UPDATE SET monthly_limit = excluded.monthly_limit, updated_at = datetime('now')`
  ).run(userId, category, monthlyLimit);

  const items = getBudgetsWithSpending(userId, targetMonth);
  const saved = items.find((i) => i.category.toLowerCase() === category.toLowerCase());
  return saved!;
}

export function deleteBudget(userId: number, budgetId: number): boolean {
  const result = db
    .prepare(`DELETE FROM budgets WHERE id = ? AND user_id = ?`)
    .run(budgetId, userId);
  return result.changes > 0;
}
