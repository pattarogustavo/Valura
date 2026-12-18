import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import * as BudgetRepo from '../repositories/budget.repository';
import * as GoalsRepo  from '../repositories/goals.repository';
import * as CatRepo    from '../repositories/category.repository';
import type { BudgetMap, GoalMap, Category, MonthlySnapshot, UpsertBudgetInput, UpsertGoalInput } from '../types';

// ─── useBudget ────────────────────────────────────────────────────────────────

interface UseBudgetReturn {
  budget:       BudgetMap;
  loading:      boolean;
  error:        string | null;
  updateBudget: (input: UpsertBudgetInput) => Promise<void>;
  refresh:      () => Promise<void>;
}

export function useBudget(
  userId:    string,
  monthYear: string  // 'YYYY-MM'
): UseBudgetReturn {
  const [budget,  setBudget]  = useState<BudgetMap>({});
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await BudgetRepo.getMonthBudget(userId, monthYear);
    if (result.ok) {
      setBudget(result.data);
      setError(null);
    } else {
      setError(result.error);
    }
    setLoading(false);
  }, [userId, monthYear]);

  useEffect(() => { load(); }, [load]);

  // ── Real-time subscription: keeps every screen using this hook in sync
  //    whenever the budget changes anywhere else (e.g. another tab). ────────
  useEffect(() => {
    const channel = supabase
      .channel(`budgets:${userId}:${monthYear}`)
      .on(
        'postgres_changes',
        {
          event:  '*',
          schema: 'public',
          table:  'budgets',
          filter: `user_id=eq.${userId}`,
        },
        () => { load(); }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [userId, monthYear, load]);

  const updateBudget = useCallback(async (input: UpsertBudgetInput) => {
    // Optimistic update
    setBudget(prev => ({ ...prev, [input.cat_id]: input.amount }));
    const result = await BudgetRepo.upsertBudget(userId, input);
    if (!result.ok) {
      await load(); // rollback
      setError(result.error);
    }
  }, [userId, load]);

  return { budget, loading, error, updateBudget, refresh: load };
}

// ─── useGoals (fixed per-category spending goals, replaces monthly budgets) ───

interface UseGoalsReturn {
  goals:       GoalMap;
  loading:     boolean;
  error:       string | null;
  updateGoal:  (input: UpsertGoalInput) => Promise<void>;
  refresh:     () => Promise<void>;
}

export function useGoals(userId: string): UseGoalsReturn {
  const [goals,   setGoals]   = useState<GoalMap>({});
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await GoalsRepo.getGoals(userId);
    if (result.ok) {
      setGoals(result.data);
      setError(null);
    } else {
      setError(result.error);
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  // ── Real-time subscription: keeps every screen using this hook in sync
  //    whenever a goal changes anywhere else (e.g. another tab). ────────────
  useEffect(() => {
    const channel = supabase
      .channel(`goals:${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'goals', filter: `user_id=eq.${userId}` },
        () => { load(); }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [userId, load]);

  const updateGoal = useCallback(async (input: UpsertGoalInput) => {
    // Optimistic update
    setGoals(prev => ({ ...prev, [input.cat_id]: input.amount }));
    const result = await GoalsRepo.upsertGoal(userId, input);
    if (!result.ok) {
      await load(); // rollback
      setError(result.error);
    }
  }, [userId, load]);

  return { goals, loading, error, updateGoal, refresh: load };
}

// ─── useCategories ────────────────────────────────────────────────────────────

interface UseCategoriesReturn {
  categories:    Category[];
  loading:       boolean;
  error:         string | null;
  addCategory:   (input: Omit<Category, 'id'|'user_id'|'is_system'|'created_at'>) => Promise<void>;
  refresh:       () => Promise<void>;
}

export function useCategories(userId: string): UseCategoriesReturn {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const result = await CatRepo.getUserCategories(userId);
    if (result.ok) { setCategories(result.data); setError(null); }
    else             setError(result.error);
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  const addCategory = useCallback(async (
    input: Omit<Category, 'id'|'user_id'|'is_system'|'created_at'>
  ) => {
    const result = await CatRepo.createCategory(userId, input);
    if (result.ok) setCategories(prev => [...prev, result.data]);
    else setError(result.error);
  }, [userId]);

  return { categories, loading, error, addCategory, refresh: load };
}

// ─── useSnapshots (for Analysis screen history) ────────────────────────────────

interface UseSnapshotsReturn {
  snapshots: MonthlySnapshot[];
  loading:   boolean;
}

export function useSnapshots(userId: string): UseSnapshotsReturn {
  const [snapshots, setSnapshots] = useState<MonthlySnapshot[]>([]);
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    CatRepo.getRecentSnapshots(userId, 6).then(res => {
      if (res.ok) setSnapshots(res.data);
      setLoading(false);
    });
  }, [userId]);

  return { snapshots, loading };
}
