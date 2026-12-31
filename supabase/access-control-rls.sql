-- Local reference for Quran Companion access control.
-- Do NOT apply this file to the remote database without explicit permission.
-- This script does not drop tables, rewrite Quran content, or delete user rows.
-- It only enables RLS, grants authenticated access, and scopes rows to auth.uid().

-- Public Quran, tafsir, audio, and adhkar content is not stored in these tables.
-- Guests must not read or write personal account data.

revoke all on table public.favorites from anon;
revoke all on table public.reading_progress from anon;
revoke all on table public.memorization from anon;
revoke all on table public.memorization_reviews from anon;
revoke all on table public.memorization_goals from anon;
revoke all on table public.ayah_performance from anon;
revoke all on table public.memorization_sessions from anon;
revoke all on table public.review_history from anon;

grant select, insert, delete on table public.favorites to authenticated;
grant select, insert, update on table public.reading_progress to authenticated;
grant select, insert, update, delete on table public.memorization to authenticated;
grant select, insert, update, delete on table public.memorization_reviews to authenticated;
grant select, insert, update, delete on table public.memorization_goals to authenticated;
grant select, insert, update, delete on table public.ayah_performance to authenticated;
grant select, insert, update, delete on table public.memorization_sessions to authenticated;
grant select, insert, update, delete on table public.review_history to authenticated;

do $$
declare
  seq text;
begin
  foreach seq in array array[
    pg_get_serial_sequence('public.favorites', 'id'),
    pg_get_serial_sequence('public.memorization', 'id'),
    pg_get_serial_sequence('public.memorization_reviews', 'id'),
    pg_get_serial_sequence('public.memorization_goals', 'id'),
    pg_get_serial_sequence('public.ayah_performance', 'id'),
    pg_get_serial_sequence('public.review_history', 'id')
  ]
  loop
    if seq is not null then
      execute format('grant usage, select on sequence %s to authenticated', seq);
    end if;
  end loop;
end $$;

alter table public.favorites enable row level security;
alter table public.reading_progress enable row level security;
alter table public.memorization enable row level security;
alter table public.memorization_reviews enable row level security;
alter table public.memorization_goals enable row level security;
alter table public.ayah_performance enable row level security;
alter table public.memorization_sessions enable row level security;
alter table public.review_history enable row level security;

drop policy if exists "favorites_select_own" on public.favorites;
drop policy if exists "favorites_insert_own" on public.favorites;
drop policy if exists "favorites_delete_own" on public.favorites;
create policy "favorites_select_own"
  on public.favorites for select to authenticated
  using (auth.uid() = user_id);
create policy "favorites_insert_own"
  on public.favorites for insert to authenticated
  with check (auth.uid() = user_id);
create policy "favorites_delete_own"
  on public.favorites for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "reading_progress_select_own" on public.reading_progress;
drop policy if exists "reading_progress_insert_own" on public.reading_progress;
drop policy if exists "reading_progress_update_own" on public.reading_progress;
create policy "reading_progress_select_own"
  on public.reading_progress for select to authenticated
  using (auth.uid() = user_id);
create policy "reading_progress_insert_own"
  on public.reading_progress for insert to authenticated
  with check (auth.uid() = user_id);
create policy "reading_progress_update_own"
  on public.reading_progress for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "memorization_select_own" on public.memorization;
drop policy if exists "memorization_insert_own" on public.memorization;
drop policy if exists "memorization_update_own" on public.memorization;
drop policy if exists "memorization_delete_own" on public.memorization;
create policy "memorization_select_own"
  on public.memorization for select to authenticated
  using (auth.uid() = user_id);
create policy "memorization_insert_own"
  on public.memorization for insert to authenticated
  with check (auth.uid() = user_id);
create policy "memorization_update_own"
  on public.memorization for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "memorization_delete_own"
  on public.memorization for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "memorization_reviews_select_own" on public.memorization_reviews;
drop policy if exists "memorization_reviews_insert_own" on public.memorization_reviews;
drop policy if exists "memorization_reviews_update_own" on public.memorization_reviews;
drop policy if exists "memorization_reviews_delete_own" on public.memorization_reviews;
create policy "memorization_reviews_select_own"
  on public.memorization_reviews for select to authenticated
  using (auth.uid() = user_id);
create policy "memorization_reviews_insert_own"
  on public.memorization_reviews for insert to authenticated
  with check (auth.uid() = user_id);
create policy "memorization_reviews_update_own"
  on public.memorization_reviews for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "memorization_reviews_delete_own"
  on public.memorization_reviews for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "memorization_goals_select_own" on public.memorization_goals;
drop policy if exists "memorization_goals_insert_own" on public.memorization_goals;
drop policy if exists "memorization_goals_update_own" on public.memorization_goals;
drop policy if exists "memorization_goals_delete_own" on public.memorization_goals;
create policy "memorization_goals_select_own"
  on public.memorization_goals for select to authenticated
  using (auth.uid() = user_id);
create policy "memorization_goals_insert_own"
  on public.memorization_goals for insert to authenticated
  with check (auth.uid() = user_id);
create policy "memorization_goals_update_own"
  on public.memorization_goals for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "memorization_goals_delete_own"
  on public.memorization_goals for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "ayah_performance_select_own" on public.ayah_performance;
drop policy if exists "ayah_performance_insert_own" on public.ayah_performance;
drop policy if exists "ayah_performance_update_own" on public.ayah_performance;
drop policy if exists "ayah_performance_delete_own" on public.ayah_performance;
create policy "ayah_performance_select_own"
  on public.ayah_performance for select to authenticated
  using (auth.uid() = user_id);
create policy "ayah_performance_insert_own"
  on public.ayah_performance for insert to authenticated
  with check (auth.uid() = user_id);
create policy "ayah_performance_update_own"
  on public.ayah_performance for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "ayah_performance_delete_own"
  on public.ayah_performance for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "memorization_sessions_select_own" on public.memorization_sessions;
drop policy if exists "memorization_sessions_insert_own" on public.memorization_sessions;
drop policy if exists "memorization_sessions_update_own" on public.memorization_sessions;
drop policy if exists "memorization_sessions_delete_own" on public.memorization_sessions;
create policy "memorization_sessions_select_own"
  on public.memorization_sessions for select to authenticated
  using (auth.uid() = user_id);
create policy "memorization_sessions_insert_own"
  on public.memorization_sessions for insert to authenticated
  with check (auth.uid() = user_id);
create policy "memorization_sessions_update_own"
  on public.memorization_sessions for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "memorization_sessions_delete_own"
  on public.memorization_sessions for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "review_history_select_own" on public.review_history;
drop policy if exists "review_history_insert_own" on public.review_history;
drop policy if exists "review_history_update_own" on public.review_history;
drop policy if exists "review_history_delete_own" on public.review_history;
create policy "review_history_select_own"
  on public.review_history for select to authenticated
  using (auth.uid() = user_id);
create policy "review_history_insert_own"
  on public.review_history for insert to authenticated
  with check (auth.uid() = user_id);
create policy "review_history_update_own"
  on public.review_history for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "review_history_delete_own"
  on public.review_history for delete to authenticated
  using (auth.uid() = user_id);
