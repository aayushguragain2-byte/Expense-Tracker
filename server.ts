import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  clearSessionCookie,
  createSessionJwt,
  extractSessionToken,
  hashPassword,
  setSessionCookie,
  verifyCsrfProtection,
  verifyPassword,
  verifySessionJwt,
} from './server/auth.ts';
import {
  bootstrapAdminAccount,
  createTransaction,
  createUser,
  deleteBudget,
  deleteTransaction,
  findUserByEmailOrUsername,
  findUserById,
  findUserByIdentifier,
  getAdminStats,
  getBudgetsWithSpending,
  listAllUsersForAdmin,
  promoteAdminByEmailIfPresent,
  promoteUserToAdminById,
  queryTransactions,
  updateTransaction,
  updateUserFlagsByAdmin,
  updateUserSettings,
  upsertBudget,
} from './server/db.ts';
import type {
  SortOrder,
  TransactionPayload,
  TransactionType,
  UserProfile,
  UserSettingsPayload,
} from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface AuthenticatedRequest extends Request {
  user?: UserProfile;
}

const DEFAULT_ADMIN_EMAIL = 'aayushguragain2@gmail.com';

function getConfiguredAdminEmail(): string {
  const raw = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return raw || DEFAULT_ADMIN_EMAIL;
}

function runEnvAdminBootstrap(): void {
  const adminEmail = getConfiguredAdminEmail();
  const adminPassword = process.env.ADMIN_PASSWORD ?? '';
  if (!adminPassword) {
    promoteAdminByEmailIfPresent(adminEmail);
    return;
  }

  const adminUsername =
    process.env.ADMIN_USERNAME?.trim() || adminEmail.split('@')[0] || 'admin';
  const forcePassword = process.env.ADMIN_FORCE_PASSWORD?.toLowerCase() === 'true';

  bootstrapAdminAccount({
    email: adminEmail,
    username: adminUsername,
    hashedPassword: hashPassword(adminPassword),
    forcePassword,
    countryCode: 'NP',
    currencyCode: 'NPR',
    locale: 'en-NP',
  });
}

runEnvAdminBootstrap();

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

function validateCurrencySettings(body: unknown): {
  valid: boolean;
  error?: string;
  data?: UserSettingsPayload;
} {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Invalid settings payload.' };
  }
  const raw = body as Record<string, unknown>;
  const countryCode = typeof raw.country_code === 'string' ? raw.country_code.trim().toUpperCase() : '';
  const currencyCode = typeof raw.currency_code === 'string' ? raw.currency_code.trim().toUpperCase() : '';
  const locale = typeof raw.locale === 'string' ? raw.locale.trim() : '';

  if (!/^[A-Z]{2}$/.test(countryCode)) {
    return { valid: false, error: 'Country code must be a 2-letter ISO code.' };
  }
  if (!/^[A-Z]{3}$/.test(currencyCode)) {
    return { valid: false, error: 'Currency code must be a 3-letter ISO 4217 code.' };
  }
  if (!/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(locale)) {
    return { valid: false, error: 'Locale must be a valid BCP 47 tag (e.g. en-US).' };
  }

  try {
    new Intl.NumberFormat(locale, { style: 'currency', currency: currencyCode }).format(1);
  } catch {
    return { valid: false, error: 'Unsupported locale or currency code.' };
  }

  return {
    valid: true,
    data: {
      country_code: countryCode,
      currency_code: currencyCode,
      locale,
    },
  };
}

function validateTransactionBody(body: unknown): {
  valid: boolean;
  error?: string;
  data?: TransactionPayload;
} {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Invalid request payload.' };
  }

  const raw = body as Record<string, unknown>;
  const type = raw.type;
  if (type !== 'income' && type !== 'expense') {
    return { valid: false, error: 'Transaction type must be income or expense.' };
  }

  const parsedAmount = typeof raw.amount === 'number' ? raw.amount : Number(raw.amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount > 1_000_000_000) {
    return { valid: false, error: 'Amount must be a positive number up to 1,000,000,000.' };
  }
  const amount = Math.round(parsedAmount * 100) / 100;

  if (typeof raw.category !== 'string') {
    return { valid: false, error: 'Category is required.' };
  }
  const category = raw.category.trim();
  if (category.length === 0 || category.length > 60) {
    return { valid: false, error: 'Category must be between 1 and 60 characters.' };
  }

  if (typeof raw.description !== 'string') {
    return { valid: false, error: 'Description is required.' };
  }
  const description = raw.description.trim();
  if (description.length === 0 || description.length > 200) {
    return { valid: false, error: 'Description must be between 1 and 200 characters.' };
  }

  if (typeof raw.date !== 'string' || !isValidIsoDate(raw.date)) {
    return { valid: false, error: 'Date must be a valid YYYY-MM-DD calendar date.' };
  }

  let currencyCode: string | undefined;
  if (typeof raw.currency_code === 'string' && raw.currency_code.trim().length > 0) {
    const candidate = raw.currency_code.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(candidate)) {
      return { valid: false, error: 'Currency code must be a 3-letter ISO code.' };
    }
    currencyCode = candidate;
  }

  return {
    valid: true,
    data: {
      type,
      amount,
      currency_code: currencyCode,
      category,
      description,
      date: raw.date,
    },
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  if (!verifyCsrfProtection(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }
  next();
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractSessionToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const payload = verifySessionJwt(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }

  const user = findUserById(payload.sub);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }

  if (!user.is_active) {
    clearSessionCookie(res);
    res.status(403).json({ error: 'Account disabled by an administrator.' });
    return;
  }

  req.user = user;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user || !req.user.is_admin) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/register', requireCsrf, (req: Request, res: Response) => {
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const username = typeof raw.username === 'string' ? raw.username.trim() : '';
    const email = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
    const password = typeof raw.password === 'string' ? raw.password : '';

    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) {
      res.status(400).json({
        error: 'Username must be 3-32 characters (letters, numbers, _, ., -).',
      });
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    let countryCode = 'US';
    let currencyCode = 'USD';
    let locale = 'en-US';

    if (raw.country_code || raw.currency_code || raw.locale) {
      const settingsCheck = validateCurrencySettings({
        country_code: raw.country_code ?? 'US',
        currency_code: raw.currency_code ?? 'USD',
        locale: raw.locale ?? 'en-US',
      });
      if (!settingsCheck.valid || !settingsCheck.data) {
        res.status(400).json({ error: settingsCheck.error });
        return;
      }
      countryCode = settingsCheck.data.country_code;
      currencyCode = settingsCheck.data.currency_code;
      locale = settingsCheck.data.locale;
    }

    try {
      const existing = findUserByEmailOrUsername(email, username);
      if (existing) {
        res.status(409).json({ error: 'An account with that email or username already exists.' });
        return;
      }

      const isConfiguredAdmin = email === getConfiguredAdminEmail();
      const hashedPassword = hashPassword(password);
      const user = createUser({
        username,
        email,
        hashedPassword,
        countryCode,
        currencyCode,
        locale,
        isAdmin: isConfiguredAdmin,
      });

      const token = createSessionJwt(user.id);
      setSessionCookie(res, token);
      res.status(201).json({ user });
    } catch (error) {
      console.error('Failed to register user:', error);
      res.status(500).json({ error: 'Unable to create account.' });
    }
  });

  app.post('/api/login', requireCsrf, (req: Request, res: Response) => {
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const identifier =
      typeof raw.identifier === 'string'
        ? raw.identifier.trim()
        : typeof raw.email === 'string'
          ? raw.email.trim()
          : '';
    const password = typeof raw.password === 'string' ? raw.password : '';

    if (!identifier || !password) {
      res.status(400).json({ error: 'Email/username and password are required.' });
      return;
    }

    const userRecord = findUserByIdentifier(identifier);
    if (!userRecord || !verifyPassword(password, userRecord.hashed_password)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    if (!userRecord.is_active) {
      clearSessionCookie(res);
      res.status(403).json({ error: 'This account has been disabled by an administrator.' });
      return;
    }

    let isAdmin = userRecord.is_admin;
    if (!isAdmin && userRecord.email.toLowerCase() === getConfiguredAdminEmail()) {
      const promoted = promoteUserToAdminById(userRecord.id);
      if (promoted) {
        isAdmin = promoted.is_admin;
      }
    }

    const token = createSessionJwt(userRecord.id);
    setSessionCookie(res, token);

    const user: UserProfile = {
      id: userRecord.id,
      username: userRecord.username,
      email: userRecord.email,
      country_code: userRecord.country_code,
      currency_code: userRecord.currency_code,
      locale: userRecord.locale,
      is_admin: isAdmin,
      is_active: userRecord.is_active,
      created_at: userRecord.created_at,
    };

    res.json({ user });
  });

  app.post('/api/logout', requireCsrf, (_req: Request, res: Response) => {
    clearSessionCookie(res);
    res.json({ loggedOut: true });
  });

  app.get('/api/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.user });
  });

  app.put('/api/settings', requireCsrf, requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const check = validateCurrencySettings(req.body);
    if (!check.valid || !check.data) {
      res.status(400).json({ error: check.error });
      return;
    }

    try {
      const updated = updateUserSettings(req.user!.id, check.data);
      if (!updated) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      res.json({ user: updated });
    } catch (error) {
      console.error('Failed to update settings:', error);
      res.status(500).json({ error: 'Unable to update settings.' });
    }
  });

  app.get('/api/admin/stats', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    try {
      const stats = getAdminStats();
      res.json(stats);
    } catch (error) {
      console.error('Failed to load admin stats:', error);
      res.status(500).json({ error: 'Unable to load system statistics.' });
    }
  });

  app.get('/api/admin/users', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
    try {
      const users = listAllUsersForAdmin();
      res.json({ users });
    } catch (error) {
      console.error('Failed to list users:', error);
      res.status(500).json({ error: 'Unable to load users.' });
    }
  });

  app.patch(
    '/api/admin/users/:id',
    requireCsrf,
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const idParam = String(req.params.id ?? '');
      if (!/^\d+$/.test(idParam)) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      const targetUserId = Number.parseInt(idParam, 10);

      const raw = (req.body ?? {}) as Record<string, unknown>;
      const hasActive = typeof raw.is_active === 'boolean';
      const hasAdmin = typeof raw.is_admin === 'boolean';

      if (!hasActive && !hasAdmin) {
        res.status(400).json({ error: 'Provide is_active and/or is_admin boolean values.' });
        return;
      }

      if (targetUserId === req.user!.id) {
        if ((hasActive && raw.is_active === false) || (hasAdmin && raw.is_admin === false)) {
          res.status(400).json({
            error: 'Administrators cannot disable or demote their own account.',
          });
          return;
        }
      }

      try {
        const updated = updateUserFlagsByAdmin(targetUserId, {
          is_active: hasActive ? (raw.is_active as boolean) : undefined,
          is_admin: hasAdmin ? (raw.is_admin as boolean) : undefined,
        });

        if (!updated) {
          res.status(404).json({ error: 'User not found.' });
          return;
        }

        res.json({ user: updated });
      } catch (error) {
        console.error('Failed to update user status:', error);
        res.status(500).json({ error: 'Unable to update user.' });
      }
    }
  );

  app.get('/api/transactions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    try {
      const rawType = typeof req.query.type === 'string' ? req.query.type : 'all';
      const type: 'all' | TransactionType =
        rawType === 'income' || rawType === 'expense' ? rawType : 'all';

      const category = typeof req.query.category === 'string' ? req.query.category : 'all';
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const month = typeof req.query.month === 'string' ? req.query.month : '';
      const rawSort = typeof req.query.sort === 'string' ? req.query.sort : 'date_desc';
      const validSorts: SortOrder[] = ['date_desc', 'date_asc', 'amount_desc', 'amount_asc'];
      const sort: SortOrder = validSorts.includes(rawSort as SortOrder)
        ? (rawSort as SortOrder)
        : 'date_desc';

      const data = queryTransactions(req.user!.id, { type, category, search, month, sort });
      res.json(data);
    } catch (error) {
      console.error('Failed to query transactions:', error);
      res.status(500).json({ error: 'Unable to load transactions.' });
    }
  });

  app.post('/api/transactions', requireCsrf, requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const check = validateTransactionBody(req.body);
    if (!check.valid || !check.data) {
      res.status(400).json({ error: check.error });
      return;
    }

    try {
      const created = createTransaction(req.user!.id, req.user!.currency_code, check.data);
      res.status(201).json(created);
    } catch (error) {
      console.error('Failed to create transaction:', error);
      res.status(500).json({ error: 'Unable to save transaction.' });
    }
  });

  app.put('/api/transactions/:id', requireCsrf, requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const idParam = String(req.params.id ?? '');
    if (!/^\d+$/.test(idParam)) {
      res.status(400).json({ error: 'Invalid transaction ID.' });
      return;
    }
    const id = Number.parseInt(idParam, 10);

    const check = validateTransactionBody(req.body);
    if (!check.valid || !check.data) {
      res.status(400).json({ error: check.error });
      return;
    }

    try {
      const updated = updateTransaction(req.user!.id, id, req.user!.currency_code, check.data);
      if (!updated) {
        res.status(404).json({ error: 'Transaction not found.' });
        return;
      }
      res.json(updated);
    } catch (error) {
      console.error('Failed to update transaction:', error);
      res.status(500).json({ error: 'Unable to update transaction.' });
    }
  });

  app.delete('/api/transactions/:id', requireCsrf, requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const idParam = String(req.params.id ?? '');
    if (!/^\d+$/.test(idParam)) {
      res.status(400).json({ error: 'Invalid transaction ID.' });
      return;
    }
    const id = Number.parseInt(idParam, 10);

    try {
      const deleted = deleteTransaction(req.user!.id, id);
      if (!deleted) {
        res.status(404).json({ error: 'Transaction not found.' });
        return;
      }
      res.json({ deleted: true, id });
    } catch (error) {
      console.error('Failed to delete transaction:', error);
      res.status(500).json({ error: 'Unable to delete transaction.' });
    }
  });

  app.get('/api/budgets', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    try {
      const month = typeof req.query.month === 'string' ? req.query.month : undefined;
      const budgets = getBudgetsWithSpending(req.user!.id, month);
      res.json({ budgets });
    } catch (error) {
      console.error('Failed to load budgets:', error);
      res.status(500).json({ error: 'Unable to load monthly budgets.' });
    }
  });

  app.post('/api/budgets', requireCsrf, requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const category = typeof raw.category === 'string' ? raw.category.trim() : '';
    const parsedLimit =
      typeof raw.monthly_limit === 'number' ? raw.monthly_limit : Number(raw.monthly_limit);

    if (category.length === 0 || category.length > 60) {
      res.status(400).json({ error: 'Category must be between 1 and 60 characters.' });
      return;
    }

    if (!Number.isFinite(parsedLimit) || parsedLimit <= 0 || parsedLimit > 1_000_000_000) {
      res.status(400).json({ error: 'Monthly limit must be a positive number.' });
      return;
    }

    try {
      const month = typeof raw.month === 'string' ? raw.month : undefined;
      const budget = upsertBudget(
        req.user!.id,
        category,
        Math.round(parsedLimit * 100) / 100,
        month
      );
      res.status(201).json(budget);
    } catch (error) {
      console.error('Failed to save budget:', error);
      res.status(500).json({ error: 'Unable to save monthly budget.' });
    }
  });

  app.delete('/api/budgets/:id', requireCsrf, requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const idParam = String(req.params.id ?? '');
    if (!/^\d+$/.test(idParam)) {
      res.status(400).json({ error: 'Invalid budget ID.' });
      return;
    }
    const id = Number.parseInt(idParam, 10);

    try {
      const deleted = deleteBudget(req.user!.id, id);
      if (!deleted) {
        res.status(404).json({ error: 'Budget not found.' });
        return;
      }
      res.json({ deleted: true, id });
    } catch (error) {
      console.error('Failed to delete budget:', error);
      res.status(500).json({ error: 'Unable to delete budget.' });
    }
  });

  app.get('/api/export/csv', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    try {
      const { transactions } = queryTransactions(req.user!.id, { sort: 'date_desc' });
      const header = [
        'ID',
        'Date',
        'Type',
        'Category',
        'Description',
        'Amount',
        'Currency',
      ];
      const lines = [
        header.join(','),
        ...transactions.map((tx) =>
          [
            escapeCsvCell(tx.id),
            escapeCsvCell(tx.date),
            escapeCsvCell(tx.type),
            escapeCsvCell(tx.category),
            escapeCsvCell(tx.description),
            escapeCsvCell(tx.amount.toFixed(2)),
            escapeCsvCell(tx.currency_code || req.user!.currency_code),
          ].join(',')
        ),
      ];

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="clearledger-transactions.csv"');
      res.send(lines.join('\n'));
    } catch (error) {
      console.error('Failed to export CSV:', error);
      res.status(500).json({ error: 'Unable to export CSV.' });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClearLedger server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
