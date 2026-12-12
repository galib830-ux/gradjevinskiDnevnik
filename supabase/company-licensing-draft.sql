-- DRAFT: company licensing for the deployed test/ application.
-- Review and run integration tests before applying to production.
begin;
alter table public.account_profiles add column company_limit integer not null default 1 check (company_limit between 1 and 100);
alter table public.account_profiles add column extra_company_price_rsd numeric(12,2) check (extra_company_price_rsd >= 0);
-- Preserve the entitlement of every existing account; never delete firms during migration.
update public.account_profiles a set company_limit=greatest(1,coalesce((
 select jsonb_array_length(w.data->'companies') from public.user_workspaces w
 where w.user_id=a.user_id and jsonb_typeof(w.data->'companies')='array'
),0));
create table public.company_license_requests (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references public.account_profiles(user_id) on delete cascade,
 kind text not null check (kind in ('expand','change','successor','archive')),
 company_id text,
 details jsonb not null check(jsonb_typeof(details)='object' and octet_length(details::text)<=12000),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(),
 decided_at timestamptz,
 decided_by uuid references auth.users(id) on delete set null,
 decision_note text,
 previous_company jsonb,
 resulting_company jsonb
);
alter table public.company_license_requests enable row level security;
revoke all on public.company_license_requests from public, anon, authenticated;
grant select on public.company_license_requests to authenticated;
grant insert(kind,company_id,details) on public.company_license_requests to authenticated;
create policy company_request_read on public.company_license_requests for select to authenticated
 using (public.current_access() and (user_id=auth.uid() or exists(select 1 from public.account_profiles p where p.user_id=auth.uid() and p.is_admin and not p.must_change_password)));
create policy company_request_submit on public.company_license_requests for insert to authenticated
 with check (public.current_access() and user_id=auth.uid() and status='pending' and exists(select 1 from public.account_profiles p where p.user_id=auth.uid() and not p.must_change_password));
create index company_request_owner_idx on public.company_license_requests(user_id,created_at desc);
create index company_request_pending_idx on public.company_license_requests(created_at) where status='pending';

create function private.company_array(payload jsonb) returns jsonb language sql immutable set search_path='' as $$
 select case when jsonb_typeof(payload->'companies')='array' then payload->'companies' else '[]'::jsonb end
$$;
create function private.company_identity(c jsonb) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('name',coalesce(c->>'name',''),'address',coalesce(c->>'address',''),'city',coalesce(c->>'city',''),
 'pib',coalesce(c->>'pib',''),'regNumber',coalesce(c->>'regNumber',''),'archived',coalesce((c->>'archived')::boolean,false))
$$;
create function private.company_valid(c jsonb) returns boolean language sql immutable set search_path='' as $$
 select coalesce(length(trim(c->>'name')) between 1 and 250,false)
 and coalesce(length(trim(c->>'address')) between 1 and 250,false)
 and coalesce(length(trim(c->>'city')) between 1 and 150,false)
 and coalesce(c->>'pib' ~ '^[0-9]{9}$',false)
 and coalesce(c->>'regNumber' ~ '^[0-9]{8}$',false)
$$;
create function private.company_active_count(payload jsonb) returns integer language sql immutable set search_path='' as $$
 select count(*)::integer from jsonb_array_elements(private.company_array(payload)) c where not coalesce((c->>'archived')::boolean,false)
$$;
-- Validate workspace writes at the table level, including direct REST writes and older clients.
-- Server-side admin operations are the only way to replace identity/archive a company.
create function private.enforce_company_license() returns trigger language plpgsql set search_path='' as $$
declare old_data jsonb; new_data jsonb; old_companies jsonb; new_companies jsonb;
 c jsonb; prior jsonb; p jsonb; old_p jsonb; j jsonb; old_j jsonb; old_trash jsonb;
 lim integer;
begin
 if current_user not in ('authenticated','anon') then
   if tg_op='DELETE' then return old; else return new; end if;
 end if;
 if tg_op='DELETE' then raise exception 'Licencirane firme se ne mogu brisati.'; end if;
 if auth.uid() is null or new.user_id<>auth.uid() or not public.current_access() then raise exception 'Pristup nije dozvoljen.'; end if;
 if tg_op='UPDATE' then
   if old.user_id<>new.user_id then raise exception 'Vlasnik se ne može promeniti.'; end if;
   old_data:=old.data;
 else old_data:='{}'::jsonb; end if;
 new_data:=new.data;
 old_companies:=private.company_array(old_data);
 new_companies:=private.company_array(new_data);
 if jsonb_typeof(new_data->'companies') is distinct from 'array' and jsonb_array_length(old_companies)>0 then raise exception 'Podaci firme ne mogu biti uklonjeni.'; end if;
 select company_limit into lim from public.account_profiles where user_id=new.user_id;
 if private.company_active_count(new_data)>coalesce(lim,1) then raise exception 'Dostignut je limit firmi iz licence.'; end if;
 if exists(select 1 from jsonb_array_elements(new_companies) x where coalesce(x->>'id','')='' or jsonb_typeof(x)<>'object')
 or exists(select 1 from jsonb_array_elements(new_companies) x group by x->>'id' having count(*)>1)
 or exists(select 1 from jsonb_array_elements(new_companies) x where coalesce(x->>'pib','')<>'' group by x->>'pib' having count(*)>1)
 or exists(select 1 from jsonb_array_elements(new_companies) x where coalesce(x->>'regNumber','')<>'' group by x->>'regNumber' having count(*)>1)
 then raise exception 'Neispravni ili duplirani podaci firme.'; end if;
 for c in select value from jsonb_array_elements(old_companies) loop
   select value into prior from jsonb_array_elements(new_companies) where value->>'id'=c->>'id';
   if prior is null or private.company_identity(prior) is distinct from private.company_identity(c) then
     raise exception 'Za promenu ili arhiviranje firme potrebno je odobrenje administratora.';
   end if;
   if coalesce((c->>'archived')::boolean,false) and (
      (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from jsonb_array_elements(coalesce(new_data->'projects','[]')) x where x->>'companyId'=c->>'id')
      is distinct from
      (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from jsonb_array_elements(coalesce(old_data->'projects','[]')) x where x->>'companyId'=c->>'id')
      or
      (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from jsonb_array_elements(coalesce(new_data->'investors','[]')) x where x->>'companyId'=c->>'id')
      is distinct from
      (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from jsonb_array_elements(coalesce(old_data->'investors','[]')) x where x->>'companyId'=c->>'id')
      or
      (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from jsonb_array_elements(coalesce(new_data->'trash','[]')) x where exists(select 1 from jsonb_array_elements(coalesce(old_data->'projects','[]')) p0 where p0->>'companyId'=c->>'id' and p0->>'id'=x->>'projectId'))
      is distinct from
      (select coalesce(jsonb_agg(x order by x->>'id'),'[]') from jsonb_array_elements(coalesce(old_data->'trash','[]')) x where exists(select 1 from jsonb_array_elements(coalesce(old_data->'projects','[]')) p0 where p0->>'companyId'=c->>'id' and p0->>'id'=x->>'projectId'))
   ) then raise exception 'Arhivirana firma je dostupna samo za pregled.'; end if;
 end loop;
 for c in select value from jsonb_array_elements(new_companies) loop
   if not exists(select 1 from jsonb_array_elements(old_companies) x where x->>'id'=c->>'id') and
     (not private.company_valid(c) or coalesce((c->>'archived')::boolean,false)) then raise exception 'Unesite naziv, adresu, mesto, PIB i matični broj firme.'; end if;
 end loop;
 -- New trash journals cannot be used to introduce a different contractor identity.
 for j in select value from jsonb_array_elements(coalesce(new_data->'trash','[]')) where value->>'kind'='journal' loop
   if not exists(select 1 from jsonb_array_elements(coalesce(old_data->'trash','[]')) t where t=j) and not exists(
     select 1 from jsonb_array_elements(coalesce(old_data->'projects','[]')) pr
     cross join lateral jsonb_array_elements(coalesce(pr->'journals','[]')) jr
     where pr->>'id'=j->>'projectId' and jr->>'id'=j->'item'->>'id'
       and coalesce(jr->>'contractor','')=coalesce(j->'item'->>'contractor','')
       and coalesce(jr->>'contractorAddress','')=coalesce(j->'item'->>'contractorAddress','')
       and coalesce(jr->>'contractorCity','')=coalesce(j->'item'->>'contractorCity','')
   ) and not exists(
     select 1 from jsonb_array_elements(coalesce(new_data->'projects','[]')) pr
     join lateral jsonb_array_elements(new_companies) c0 on c0->>'id'=pr->>'companyId'
     where pr->>'id'=j->>'projectId' and not coalesce((c0->>'archived')::boolean,false)
       and coalesce(j->'item'->>'contractor','')=coalesce(c0->>'name','')
       and coalesce(j->'item'->>'contractorAddress','')=coalesce(c0->>'address','')
       and coalesce(j->'item'->>'contractorCity','')=coalesce(c0->>'city','')
   ) then raise exception 'Podaci izvođača u korpi nisu validni.'; end if;
 end loop;
 -- Preserve original contractor data on existing journals and prevent changing a project's owner.
 for p in select value from jsonb_array_elements(coalesce(new_data->'projects','[]')) loop
   select value into c from jsonb_array_elements(new_companies) where value->>'id'=p->>'companyId';
   if c is null then raise exception 'Objekat mora pripadati registrovanoj firmi.'; end if;
   select value into old_p from jsonb_array_elements(coalesce(old_data->'projects','[]')) where value->>'id'=p->>'id';
   if old_p is not null and old_p->>'companyId' is distinct from p->>'companyId' then raise exception 'Firma objekta ne može se promeniti.'; end if;
   for j in select value from jsonb_array_elements(coalesce(p->'journals','[]')) loop
      select value into old_j from jsonb_array_elements(coalesce(old_p->'journals','[]')) where value->>'id'=j->>'id';
      if old_j is null then
        select value->'item' into old_j from jsonb_array_elements(coalesce(old_data->'trash','[]'))
          where value->>'kind'='journal' and value->>'projectId'=p->>'id' and value->'item'->>'id'=j->>'id';
      end if;
      if old_j is not null then
        if coalesce(j->>'contractor','') is distinct from coalesce(old_j->>'contractor','')
         or coalesce(j->>'contractorAddress','') is distinct from coalesce(old_j->>'contractorAddress','')
         or coalesce(j->>'contractorCity','') is distinct from coalesce(old_j->>'contractorCity','')
        then raise exception 'Originalni podaci izvođača dnevnika ne mogu se menjati.'; end if;
      elsif coalesce(j->>'contractor','')<>coalesce(c->>'name','')
         or coalesce(j->>'contractorAddress','')<>coalesce(c->>'address','')
         or coalesce(j->>'contractorCity','')<>coalesce(c->>'city','')
      then raise exception 'Novi dnevnik mora koristiti podatke registrovane firme.'; end if;
   end loop;
 end loop;
 return new;
end $$;
create trigger enforce_company_license before insert or update or delete on public.user_workspaces
 for each row execute function private.enforce_company_license();

-- Admin functions operate on authoritative values, never client-provided authorization flags.
create function private.require_company_admin() returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not private.current_access() or not exists(
 select 1 from public.account_profiles where user_id=auth.uid() and is_admin and not must_change_password
 ) then raise exception 'Samo administrator može izvršiti ovu radnju.'; end if;
end $$;
create function private.company_admin_list() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform private.require_company_admin();
 return (select coalesce(jsonb_agg(jsonb_build_object('user_id',p.user_id,'company_limit',p.company_limit,'extra_company_price_rsd',p.extra_company_price_rsd,
 'companies',private.company_array(w.data),'active_count',private.company_active_count(w.data))),'[]')
 from public.account_profiles p left join public.user_workspaces w on w.user_id=p.user_id);
end $$;
create function public.company_admin_list() returns jsonb language sql set search_path='' as $$ select private.company_admin_list() $$;
create function private.company_admin_set_limit(target uuid, new_limit integer, price numeric) returns void language plpgsql security definer set search_path='' as $$
declare w jsonb;
begin
 perform private.require_company_admin();
 if new_limit is null or new_limit not between 1 and 100 or (price is not null and price<0) then raise exception 'Neispravan limit ili cena.'; end if;
 select data into w from public.user_workspaces where user_id=target for update;
 if new_limit<private.company_active_count(w) then raise exception 'Prvo arhivirajte dodatne firme.'; end if;
 update public.account_profiles set company_limit=new_limit,extra_company_price_rsd=price where user_id=target;
 if not found then raise exception 'Nalog ne postoji.'; end if;
 insert into public.smart_admin_events(actor_id,target_id,action) values(auth.uid(),target,'company_license_limit');
end $$;
create function public.company_admin_set_limit(target uuid,new_limit integer,price numeric) returns void language sql set search_path='' as $$ select private.company_admin_set_limit(target,new_limit,price) $$;

create function private.company_admin_resolve(request_id uuid, approve boolean, note text) returns void language plpgsql security definer set search_path='' as $$
declare r public.company_license_requests%rowtype; w jsonb; companies jsonb; original jsonb; revised jsonb; replacement jsonb; projects jsonb; target_limit integer; n integer; 
begin
 perform private.require_company_admin();
 select * into r from public.company_license_requests where id=request_id for update;
 if not found or r.status<>'pending' then raise exception 'Zahtev više nije na čekanju.'; end if;
 if approve then
   select data into w from public.user_workspaces where user_id=r.user_id for update;
   if r.kind='expand' then
     n:=(r.details->>'additional')::integer;
     if n is null or n not between 1 and 99 then raise exception 'Neispravan broj dodatnih firmi.'; end if;
     update public.account_profiles set company_limit=company_limit+n where user_id=r.user_id;
   else
     if w is null then raise exception 'Nalog nema radni prostor.'; end if;
     companies:=private.company_array(w);
     select value into original from jsonb_array_elements(companies) where value->>'id'=r.company_id;
     if original is null or coalesce((original->>'archived')::boolean,false) then raise exception 'Firma nije aktivna.'; end if;
     if r.kind='change' then
       revised:=original || jsonb_build_object('name',trim(r.details->>'name'),'address',trim(r.details->>'address'),'city',trim(r.details->>'city'),'pib',trim(r.details->>'pib'),'regNumber',trim(r.details->>'regNumber'));
       if not private.company_valid(revised) then raise exception 'Proverite obavezne podatke firme.'; end if;
       if (coalesce(original->>'pib','')<>'' and original->>'pib'<>revised->>'pib') or
          (coalesce(original->>'regNumber','')<>'' and original->>'regNumber'<>revised->>'regNumber') then raise exception 'Promena identiteta zahteva postupak naslednika.'; end if;
     elsif r.kind='successor' then
       revised:=original || '{"archived":true}'::jsonb;
       replacement:=jsonb_build_object('id',gen_random_uuid()::text,'name',trim(r.details->>'name'),'address',trim(r.details->>'address'),'city',trim(r.details->>'city'),'pib',trim(r.details->>'pib'),'regNumber',trim(r.details->>'regNumber'),'archived',false);
       if not private.company_valid(replacement) or replacement->>'pib'=original->>'pib' or replacement->>'regNumber'=original->>'regNumber' then raise exception 'Naslednik mora imati proverene nove identifikacione podatke.'; end if;
     else revised:=original || '{"archived":true}'::jsonb;
       if private.company_active_count(w)<=1 then raise exception 'Poslednja aktivna firma može se zameniti samo potvrđenim naslednikom.'; end if;
     end if;
     if exists(select 1 from jsonb_array_elements(companies) x where x->>'id'<>r.company_id and
       ((coalesce(revised->>'pib','')<>'' and x->>'pib'=revised->>'pib') or (coalesce(revised->>'regNumber','')<>'' and x->>'regNumber'=revised->>'regNumber') or
       (replacement is not null and (x->>'pib'=replacement->>'pib' or x->>'regNumber'=replacement->>'regNumber')))) then raise exception 'Firma sa ovim identifikatorom već postoji.'; end if;
     -- Freeze any old contractor fallback before changing the company record.
     select coalesce(jsonb_agg(case when p->>'companyId'=r.company_id then jsonb_set(p,'{journals}',(
       select coalesce(jsonb_agg(j || jsonb_build_object('contractor',coalesce(nullif(j->>'contractor',''),original->>'name',''),
       'contractorAddress',coalesce(j->>'contractorAddress',original->>'address',''),'contractorCity',coalesce(j->>'contractorCity',original->>'city','')) order by jo),'[]')
       from jsonb_array_elements(coalesce(p->'journals','[]')) with ordinality jj(j,jo)
     )) else p end order by po),'[]') into projects from jsonb_array_elements(coalesce(w->'projects','[]')) with ordinality pp(p,po);
     select coalesce(jsonb_agg(case when c->>'id'=r.company_id then revised else c end order by ord),'[]') into companies
       from jsonb_array_elements(companies) with ordinality a(c,ord);
     if replacement is not null then companies:=companies||jsonb_build_array(replacement); end if;
     w:=jsonb_set(jsonb_set(w,'{companies}',companies),'{projects}',projects);
     if coalesce((revised->>'archived')::boolean,false) and w->>'activeCompanyId'=r.company_id then
       w:=w||jsonb_build_object('activeCompanyId',coalesce(replacement->>'id',(select x->>'id' from jsonb_array_elements(companies) x where not coalesce((x->>'archived')::boolean,false) limit 1)),'activeProjectId',null,'activeJournalId',null);
     end if;
     update public.user_workspaces set data=w,revision=revision+1,updated_at=now() where user_id=r.user_id;
   end if;
 end if;
 update public.company_license_requests set status=case when approve then 'approved' else 'rejected' end,decided_by=auth.uid(),decided_at=now(),decision_note=left(coalesce(note,''),3000),previous_company=original,resulting_company=coalesce(replacement,revised) where id=request_id;
 insert into public.smart_admin_events(actor_id,target_id,action) values(auth.uid(),r.user_id,case when approve then 'company_request_approved' else 'company_request_rejected' end);
end $$;
create function public.company_admin_resolve(request_id uuid,approve boolean,note text) returns void language sql set search_path='' as $$ select private.company_admin_resolve(request_id,approve,note) $$;
-- Explicit RPC grants. Internal helpers remain in the non-exposed private schema.
revoke all on function public.company_admin_list(),public.company_admin_set_limit(uuid,integer,numeric),public.company_admin_resolve(uuid,boolean,text) from public,anon;
grant execute on function public.company_admin_list(),public.company_admin_set_limit(uuid,integer,numeric),public.company_admin_resolve(uuid,boolean,text) to authenticated;
revoke all on function private.company_admin_list(),private.company_admin_set_limit(uuid,integer,numeric),private.company_admin_resolve(uuid,boolean,text),private.require_company_admin() from public,anon;
grant execute on function private.company_admin_list(),private.company_admin_set_limit(uuid,integer,numeric),private.company_admin_resolve(uuid,boolean,text) to authenticated;
commit;
