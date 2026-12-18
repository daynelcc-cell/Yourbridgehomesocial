-- BRIDGE CHAT: tabla de suscripciones que utiliza la sección Personas.
-- Migración aditiva e idempotente: no borra tablas ni mensajes.
begin;
create table if not exists public.bridge_subscriptions (
  id uuid primary key default gen_random_uuid(),
  subscriber_id uuid not null references auth.users(id) on delete cascade,
  target_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint bridge_subscriptions_no_self check (subscriber_id <> target_id),
  constraint bridge_subscriptions_unique_pair unique (subscriber_id, target_id)
);
create index if not exists bridge_subscriptions_target_idx
  on public.bridge_subscriptions(target_id);
alter table public.bridge_subscriptions enable row level security;
drop policy if exists bridge_subscriptions_read_own on public.bridge_subscriptions;
create policy bridge_subscriptions_read_own
  on public.bridge_subscriptions for select to authenticated
  using (subscriber_id = auth.uid() or target_id = auth.uid());
drop policy if exists bridge_subscriptions_insert_own on public.bridge_subscriptions;
create policy bridge_subscriptions_insert_own
  on public.bridge_subscriptions for insert to authenticated
  with check (subscriber_id = auth.uid() and target_id <> auth.uid());
drop policy if exists bridge_subscriptions_delete_own on public.bridge_subscriptions;
create policy bridge_subscriptions_delete_own
  on public.bridge_subscriptions for delete to authenticated
  using (subscriber_id = auth.uid());
grant select, insert, delete on public.bridge_subscriptions to authenticated;
commit;
