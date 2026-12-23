-- Harden BRIDGE CHAT SECURITY DEFINER function search paths.
-- Preserve authorization checks and existing function grants.

create or replace function public.admin_delete_user(target uuid)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if not public.is_admin() then
    raise exception 'Solo el administrador puede eliminar usuarios.';
  end if;

  if target = auth.uid() then
    raise exception 'No puedes eliminar tu propia cuenta.';
  end if;

  delete from public.bridge_profiles where id = target;
  delete from auth.users where id = target;

  return 'Usuario eliminado.';
end
$function$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select auth.uid() = '2825ea45-75d3-4d71-b58e-50ff52b59f54'::uuid
      or coalesce(lower(auth.email()), '') = 'daynelcc@gmail.com';
$function$;

create or replace function public.is_chat_member(chat uuid)
returns boolean
language sql
security definer
set search_path to ''
as $function$
  select exists (
    select 1
      from public.bridge_chat_members
     where chat_id = chat
       and user_id = auth.uid()
  );
$function$;
