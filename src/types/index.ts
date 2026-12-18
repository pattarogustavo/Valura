// ─── DOMAIN TYPES ─────────────────────────────────────────────────────────────

export interface Profile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  currency_code: string;
  monthly_income: number;
  net_worth: number;
  onboarded: boolean;
  /** Monthly income goal set by the user in Goals (distinct from
   *  `monthly_income`, which is not currently editable anywhere). */
  income_goal: number;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: string;
  user_id: string | null;   // null = system default
  slug: string;
  label: string;
  icon: string;
  color: string;
  bg: string;
  type: 'income' | 'expense';
  is_system: boolean;
  sort_order: number;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  description: string;
  /** Amount in `currency` — the currency the user actually entered this in. */
  amount: number;
  /** ISO 4217 code, e.g. 'CHF', 'BRL', 'EUR'. */
  currency: string;
  /** Exchange rate from `currency` to CHF, frozen at the transaction's
   *  date. CHF-equivalent = amount * fx_rate. Always 1 for CHF entries. */
  fx_rate: number;
  cat_id: string;
  type: 'income' | 'expense';
  date: string;           // ISO 'YYYY-MM-DD'
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Budget {
  id: string;
  user_id: string;
  cat_id: string;
  amount: number;
  month_year: string;     // 'YYYY-MM'
  created_at: string;
  updated_at: string;
}

export type RecurringFrequency = 'monthly' | 'quarterly' | 'yearly';

export interface RecurringTransaction {
  id: string;
  user_id: string;
  description: string;
  amount: number;
  currency: string;
  cat_id: string;
  type: 'income' | 'expense';
  frequency: RecurringFrequency;
  start_date: string;        // ISO 'YYYY-MM-DD' — also anchors day-of-month/quarter/year
  end_date: string | null;   // ISO 'YYYY-MM-DD', inclusive — null = no end
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RecurringOccurrence {
  id: string;
  user_id: string;
  recurring_id: string;
  period_key: string;        // 'YYYY-MM' of the month it was due in
  status: 'approved' | 'rejected';
  transaction_id: string | null;
  created_at: string;
}

export interface MonthlySnapshot {
  id: string;
  user_id: string;
  month: number;          // 0-indexed
  year: number;
  total_income: number;
  total_expense: number;
  by_category: Record<string, number>;
  created_at: string;
  updated_at: string;
}

// ─── INPUT TYPES ──────────────────────────────────────────────────────────────

export type CreateTransactionInput = Omit<Transaction, 'id' | 'user_id' | 'created_at' | 'updated_at'>;
export type UpdateTransactionInput = Partial<CreateTransactionInput>;

export type CreateCategoryInput = Omit<Category, 'id' | 'user_id' | 'is_system' | 'created_at'>;
export type UpdateCategoryInput = Partial<CreateCategoryInput>;

export type CreateRecurringInput = Omit<RecurringTransaction, 'id' | 'user_id' | 'active' | 'created_at' | 'updated_at'>;
export type UpdateRecurringInput = Partial<CreateRecurringInput> & { active?: boolean };

/** A recurring rule that's due this month and hasn't been approved or
 *  rejected yet — what the Add Transaction screen offers to approve. */
export interface PendingRecurringOccurrence {
  recurring: RecurringTransaction;
  periodKey: string;
  /** The date the resulting transaction would get if approved. */
  occurrenceDate: string;
}

export type UpsertBudgetInput = {
  cat_id: string;
  amount: number;
  month_year: string;
};

export type UpsertGoalInput = {
  cat_id: string;
  amount: number;
};

export type UpdateProfileInput = Partial<Pick<Profile, 'display_name' | 'avatar_url' | 'currency_code' | 'monthly_income' | 'net_worth' | 'onboarded' | 'income_goal'>>;

// ─── AUTH TYPES ───────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  email: string | null;
  profile: Profile | null;
}

export interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  initialized: boolean;
}

export type AuthError =
  | 'invalid_credentials'
  | 'email_taken'
  | 'weak_password'
  | 'network_error'
  | 'oauth_cancelled'
  | 'email_not_confirmed'
  | 'unknown';

// ─── RESULT WRAPPER ───────────────────────────────────────────────────────────

export type Result<T> =
  | { ok: true;  data: T }
  | { ok: false; error: string; code?: AuthError };

// ─── BUDGET MAP (summary view) ────────────────────────────────────────────────

// key = cat_id, value = planned amount
export type BudgetMap = Record<string, number>;

// ─── GOALS (fixed, non-monthly spending target per category) ─────────────────

// key = cat_id, value = goal amount — same month every month until changed
export type GoalMap = Record<string, number>;

// ─── SUBSCRIPTION ─────────────────────────────────────────────────────────────

export type SubscriptionStatus =
  | 'none'           // never subscribed
  | 'trialing'       // in a free trial period
  | 'active'         // paid and current
  | 'expired'        // lapsed, not renewed
  | 'cancelled'      // user cancelled, may still be active until expires_at
  | 'billing_issue'  // payment failed, Apple/Google retrying
  | 'grace_period';  // billing issue but still within grace window

export interface Subscription {
  user_id:                string;
  revenuecat_customer_id: string | null;
  product_id:              string | null;
  entitlement:             string | null;
  status:                  SubscriptionStatus;
  store:                   string | null;
  expires_at:               string | null; // ISO timestamp
  will_renew:               boolean;
  created_at:               string;
  updated_at:               string;
}

// ─── SUPABASE DATABASE TYPES (auto-generated shape) ──────────────────────────

export type Database = {
  public: {
    Tables: {
      profiles:         { Row: Profile };
      categories:       { Row: Category };
      transactions:     { Row: Transaction };
      budgets:          { Row: Budget };
      monthly_snapshots:{ Row: MonthlySnapshot };
      subscriptions:    { Row: Subscription };
    };
  };
};
