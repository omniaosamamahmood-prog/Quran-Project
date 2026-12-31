-- Contact messages for Quran Companion.
-- Apply this file in the Supabase SQL editor only after explicit permission.
-- It does not drop tables, rewrite existing data, or create an admin UI.
-- Review submitted messages in Supabase Dashboard → Table Editor.

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  sender_name text not null,
  sender_email text,
  message_type text not null,
  message text not null,
  status text not null default 'new',
  created_at timestamptz not null default now(),
  constraint contact_messages_sender_name_check
    check (char_length(trim(sender_name)) between 2 and 80),
  constraint contact_messages_sender_email_check
    check (
      sender_email is null
      or (
        char_length(trim(sender_email)) between 5 and 254
        and sender_email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
      )
    ),
  constraint contact_messages_type_check
    check (message_type in ('problem', 'suggestion', 'general')),
  constraint contact_messages_message_check
    check (char_length(trim(message)) between 10 and 2000),
  constraint contact_messages_status_check
    check (status in ('new', 'read', 'archived'))
);

create index if not exists contact_messages_created_at_idx
  on public.contact_messages (created_at desc);

alter table public.contact_messages enable row level security;

revoke all on table public.contact_messages from anon, authenticated;
grant insert on table public.contact_messages to anon, authenticated;

drop policy if exists contact_messages_insert_anon on public.contact_messages;
create policy contact_messages_insert_anon
  on public.contact_messages
  for insert
  to anon
  with check (
    user_id is null
    and status = 'new'
  );

drop policy if exists contact_messages_insert_authenticated on public.contact_messages;
create policy contact_messages_insert_authenticated
  on public.contact_messages
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and status = 'new'
  );
