create table public.account_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique check (username ~ '^[a-z0-9_]{3,32}$'),
 is_admin boolean not null default false,
 active boolean not null default true,
 expires_at timestamptz,
 must_change_password boolean not null default true,
 created_at timestamptz not null default now()
);
alter table public.account_profiles enable row level security;
revoke all on public.account_profiles from anon, authenticated;
grant select on public.account_profiles to authenticated;
create policy own_profile on public.account_profiles for select to authenticated using (user_id = (select auth.uid()));

create table public.companies (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.account_profiles(user_id),
 name text not null,
 data jsonb not null default '{}',
 unique(id,user_id)
);
create table public.investors (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.account_profiles(user_id),
 company_id uuid not null,
 name text not null,
 data jsonb not null default '{}',
 unique(id,company_id,user_id),
 foreign key(company_id,user_id) references public.companies(id,user_id)
);
create table public.construction_sites (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.account_profiles(user_id),
 company_id uuid not null,
 investor_id uuid not null,
 name text not null,
 data jsonb not null default '{}',
 unique(id,user_id),
 foreign key(investor_id,company_id,user_id) references public.investors(id,company_id,user_id)
);
create table public.journals (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.account_profiles(user_id),
 site_id uuid not null,
 title text not null,
 data jsonb not null default '{}',
 unique(id,user_id),
 foreign key(site_id,user_id) references public.construction_sites(id,user_id)
);
create table public.journal_entries (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.account_profiles(user_id),
 journal_id uuid not null,
 number integer not null check(number>0),
 entry_date date not null,
 data jsonb not null default '{}',
 revision bigint not null default 1,
 updated_at timestamptz not null default now(),
 unique(journal_id,number),
 foreign key(journal_id,user_id) references public.journals(id,user_id)
);
do $$
declare t text;
begin
 foreach t in array array['companies','investors','construction_sites','journals','journal_entries'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 execute format('create index on public.%I(user_id)',t);
 execute format('create policy owner_access on public.%I for all to authenticated using (user_id=(select auth.uid()) and exists(select 1 from public.account_profiles p where p.user_id=(select auth.uid()) and p.active and not p.must_change_password and (p.expires_at is null or p.expires_at>now()))) with check (user_id=(select auth.uid()) and exists(select 1 from public.account_profiles p where p.user_id=(select auth.uid()) and p.active and not p.must_change_password and (p.expires_at is null or p.expires_at>now())))',t);
 end loop;
end $$;
