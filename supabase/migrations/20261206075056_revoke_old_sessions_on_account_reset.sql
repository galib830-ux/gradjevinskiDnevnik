alter table public.account_profiles add column access_after timestamptz not null default '-infinity';
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;
create function private.current_access() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
 select 1 from public.account_profiles p join auth.sessions s on s.user_id=p.user_id
 where p.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
 and s.created_at>=p.access_after and p.active
 and (p.expires_at is null or p.expires_at>now()))
$$;
revoke all on function private.current_access() from public,anon;
grant execute on function private.current_access() to authenticated;
create function public.current_access() returns boolean language sql stable security invoker set search_path='' as $$select private.current_access()$$;
revoke all on function public.current_access() from public,anon;
grant execute on function public.current_access() to authenticated;
do $$declare t text;begin
foreach t in array array['companies','investors','construction_sites','journals','journal_entries','user_workspaces'] loop
execute format('create policy current_session on public.%I as restrictive for all to authenticated using ((select private.current_access())) with check ((select private.current_access()))',t);
end loop;end $$;

