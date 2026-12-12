-- Bot Bantuan: AI that answers customer questions on bnwlab.com (Edge Function "help-bot").
-- Every question is logged here so the admin can read what customers ask. Server-only table.
create table if not exists public.bot_questions (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null,
  visitor text not null,            -- 'u:<user id>' or 'g:<hashed IP>' (daily limit key)
  question text not null,
  answer text,
  ok boolean,                       -- null while the AI is answering, false when it failed (not counted)
  page text
);
create index if not exists bot_questions_visitor_idx on public.bot_questions (visitor, created_at desc);
create index if not exists bot_questions_created_idx on public.bot_questions (created_at desc);
alter table public.bot_questions enable row level security;
revoke all on public.bot_questions from anon, authenticated;

-- Public switches (the page reads them to show the button and the daily limits). Off until the admin opens it.
insert into public.app_settings (key, value) values ('bot_enabled', '0'), ('bot_limit_user', '5'), ('bot_limit_guest', '3')
on conflict (key) do nothing;
