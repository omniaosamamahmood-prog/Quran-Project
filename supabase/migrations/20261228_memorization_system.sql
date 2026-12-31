-- Memorization goals, per-ayah performance, sessions, and review history.
-- Apply this file in the Supabase SQL editor. It does not drop or rewrite
-- public.memorization or public.memorization_reviews.
-- Existing review dates and ratings are left unchanged.

alter table public.memorization_reviews
  add column if not exists active boolean not null default true;

create table if not exists public.memorization_goals (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  start_surah integer not null,
  start_ayah integer not null,
  end_surah integer not null,
  end_ayah integer not null,
  target_date date,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memorization_goals_status_check
    check (status in ('active', 'paused', 'completed')),
  constraint memorization_goals_title_check
    check (char_length(trim(title)) between 1 and 120)
);

create table if not exists public.ayah_performance (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  surah_number integer not null,
  ayah_number integer not null,
  attempts integer not null default 0,
  successful_recalls integer not null default 0,
  failed_recalls integer not null default 0,
  consecutive_successes integer not null default 0,
  consecutive_failures integer not null default 0,
  strength integer not null default 40,
  last_rating text,
  last_assessed_at timestamptz,
  next_review_at timestamptz,
  interval_days integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ayah_performance_rating_check
    check (last_rating is null or last_rating in ('difficult', 'good', 'easy')),
  constraint ayah_performance_strength_check
    check (strength between 0 and 100),
  constraint ayah_performance_ayah_unique
    unique (user_id, surah_number, ayah_number)
);

create table if not exists public.memorization_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  memorization_id bigint references public.memorization (id) on delete set null,
  mode text not null,
  ayah_keys text[] not null,
  current_index integer not null default 0,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memorization_sessions_mode_check
    check (mode in ('practice', 'review')),
  constraint memorization_sessions_status_check
    check (status in ('active', 'completed', 'abandoned'))
);

create table if not exists public.review_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  memorization_id bigint references public.memorization (id) on delete set null,
  session_id uuid references public.memorization_sessions (id) on delete set null,
  client_id text,
  surah_number integer not null,
  ayah_number integer not null,
  rating text not null,
  previous_interval_days integer not null,
  new_interval_days integer not null,
  assessed_at timestamptz not null default now(),
  source text not null default 'assessment',
  constraint review_history_rating_check
    check (rating in ('difficult', 'good', 'easy')),
  constraint review_history_source_check
    check (source in ('assessment', 'legacy')),
  constraint review_history_client_unique
    unique (user_id, client_id)
);

create index if not exists memorization_goals_user_status_idx
  on public.memorization_goals (user_id, status);

create index if not exists ayah_performance_user_next_idx
  on public.ayah_performance (user_id, next_review_at);

create index if not exists ayah_performance_user_strength_idx
  on public.ayah_performance (user_id, strength);

create index if not exists memorization_sessions_user_status_idx
  on public.memorization_sessions (user_id, status, updated_at desc);

create index if not exists review_history_user_assessed_idx
  on public.review_history (user_id, assessed_at desc);

create index if not exists memorization_reviews_user_active_idx
  on public.memorization_reviews (user_id, active, next_review_at);

alter table public.memorization_goals enable row level security;
alter table public.ayah_performance enable row level security;
alter table public.memorization_sessions enable row level security;
alter table public.review_history enable row level security;

grant select, insert, update, delete on table public.memorization_goals to authenticated;
grant select, insert, update, delete on table public.ayah_performance to authenticated;
grant select, insert, update, delete on table public.memorization_sessions to authenticated;
grant select, insert, update, delete on table public.review_history to authenticated;

do $$
declare
  seq text;
begin
  foreach seq in array array[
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

-- Copy the latest stored rating into history once. This does not invent
-- earlier attempts, and it does not change next_review_at or last_rating.
insert into public.review_history (
  user_id,
  memorization_id,
  client_id,
  surah_number,
  ayah_number,
  rating,
  previous_interval_days,
  new_interval_days,
  assessed_at,
  source
)
select
  reviews.user_id,
  reviews.memorization_id,
  'legacy:' || reviews.id::text,
  memorization.surah_number,
  memorization.start_ayah_number,
  reviews.last_rating,
  reviews.interval_days,
  reviews.interval_days,
  coalesce(reviews.last_reviewed_at, reviews.updated_at),
  'legacy'
from public.memorization_reviews as reviews
join public.memorization as memorization
  on memorization.id = reviews.memorization_id
where reviews.last_rating is not null
on conflict (user_id, client_id) do nothing;
