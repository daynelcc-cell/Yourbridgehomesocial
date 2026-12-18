create extension if not exists pg_net;
do $$
begin
 if not exists(select 1 from vault.secrets where name='bridge_push_webhook_secret') then
  perform vault.create_secret(gen_random_uuid()::text,'bridge_push_webhook_secret','Internal webhook authentication for BRIDGE CHAT push');
 end if;
end $$;
create table if not exists public.push_subscriptions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 endpoint text not null unique,p256dh text not null,auth text not null,user_agent text,created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
create policy push_subscriptions_select_own on public.push_subscriptions for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists push_subscriptions_insert_own on public.push_subscriptions;
create policy push_subscriptions_insert_own on public.push_subscriptions for insert to authenticated with check ((select auth.uid())=user_id);
drop policy if exists push_subscriptions_update_own on public.push_subscriptions;
create policy push_subscriptions_update_own on public.push_subscriptions for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
drop policy if exists push_subscriptions_delete_own on public.push_subscriptions;
create policy push_subscriptions_delete_own on public.push_subscriptions for delete to authenticated using ((select auth.uid())=user_id);
grant select,insert,update,delete on public.push_subscriptions to authenticated;
grant select,delete on public.push_subscriptions to service_role;
create schema if not exists private;
revoke all on schema private from public,anon,authenticated;
create or replace function public.get_push_config() returns jsonb language sql security definer set search_path=''
as $$ select jsonb_build_object(
 'vapid_public',(select decrypted_secret from vault.decrypted_secrets where name='bridge_push_public_key' limit 1),
 'vapid_private',(select decrypted_secret from vault.decrypted_secrets where name='bridge_push_private_key' limit 1),
 'webhook_secret',(select decrypted_secret from vault.decrypted_secrets where name='bridge_push_webhook_secret' limit 1)); $$;
revoke all on function public.get_push_config() from public,anon,authenticated;
grant execute on function public.get_push_config() to service_role;
create or replace function public.store_push_config(p_public text,p_private text) returns void language plpgsql security definer set search_path=''
as $$ begin
 if not exists(select 1 from vault.secrets where name='bridge_push_public_key') then perform vault.create_secret(p_public,'bridge_push_public_key','VAPID public key for BRIDGE CHAT'); end if;
 if not exists(select 1 from vault.secrets where name='bridge_push_private_key') then perform vault.create_secret(p_private,'bridge_push_private_key','VAPID private key for BRIDGE CHAT'); end if;
end; $$;
revoke all on function public.store_push_config(text,text) from public,anon,authenticated;
grant execute on function public.store_push_config(text,text) to service_role;
create or replace function private.bridge_send_notification_push() returns trigger language plpgsql security definer set search_path=''
as $$ declare hook text; begin
 select decrypted_secret into hook from vault.decrypted_secrets where name='bridge_push_webhook_secret' limit 1;
 if hook is null then return new; end if;
 perform net.http_post(
  url:='https://uypowqvwaiaifrbpbhzi.supabase.co/functions/v1/push-send',
  headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||hook),
  body:=jsonb_build_object('user_id',new.user_id::text,'title',new.title,'body',coalesce(new.content,''),'url','./','tag','bridge-'||new.id::text),
  timeout_milliseconds:=10000);
 return new;
end; $$;
revoke all on function private.bridge_send_notification_push() from public,anon,authenticated;
drop trigger if exists bridge_push_after_insert on public.bridge_notifications;
create trigger bridge_push_after_insert after insert on public.bridge_notifications for each row execute function private.bridge_send_notification_push();
