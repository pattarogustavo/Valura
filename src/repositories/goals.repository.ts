import { supabase } from '../lib/supabase';
import type { GoalMap, UpsertGoalInput, Result } from '../types';

/** Returns the user's fixed per-category spending goals — one value per
 *  category, reused every month until the user changes it (no month_year). */
export async function getGoals(userId: string): Promise<Result<GoalMap>> {
  const { data, error } = await supabase
    .from('goals')
    .select('cat_id, amount')
    .eq('user_id', userId);

  if (error) return { ok: false, error: error.message };

  const map: GoalMap = {};
  for (const row of data as { cat_id: string; amount: number }[]) {
    map[row.cat_id] = Number(row.amount);
  }
  return { ok: true, data: map };
}

/** Upserts a single category's goal — creates or updates. */
export async function upsertGoal(
  userId: string,
  input: UpsertGoalInput
): Promise<Result<void>> {
  const { error } = await supabase
    .from('goals')
    .upsert(
      { user_id: userId, cat_id: input.cat_id, amount: input.amount, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,cat_id' }
    );

  if (error) return { ok: false, error: error.message };
  return { ok: true, data: undefined };
}
