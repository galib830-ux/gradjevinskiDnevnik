create table public.user_workspaces (
 user_id uuid primary key references public.account_profiles(user_id),
 data jsonb not null default '{}',
 revision bigint not null default 0,
 updated_at timestamptz not null default now()
);
alter table public.user_workspaces enable row level security;
revoke all on public.user_workspaces from anon,authenticated;
grant select,insert,update on public.user_workspaces to authenticated;
create policy own_workspace on public.user_workspaces for all to authenticated
using (user_id=(select auth.uid()) and exists(select 1 from public.account_profiles p where p.user_id=(select auth.uid()) and p.active and not p.must_change_password and (p.expires_at is null or p.expires_at>now())))
with check (user_id=(select auth.uid()) and exists(select 1 from public.account_profiles p where p.user_id=(select auth.uid()) and p.active and not p.must_change_password and (p.expires_at is null or p.expires_at>now())));
create function public.save_workspace(expected_revision bigint, payload jsonb)
returns setof public.user_workspaces language plpgsql security invoker set search_path='' as $$
begin
 if jsonb_typeof(payload)<>'object' or jsonb_typeof(payload->'projects') is distinct from 'array' then raise exception 'Invalid workspace'; end if;
 insert into public.user_workspaces(user_id) values(auth.uid()) on conflict do nothing;
 return query update public.user_workspaces set data=payload,revision=revision+1,updated_at=now()
 where user_id=auth.uid() and revision=expected_revision returning *;
end $$;
revoke all on function public.save_workspace(bigint,jsonb) from public,anon;
grant execute on function public.save_workspace(bigint,jsonb) to authenticated;

