-- Analytical cost allocation: never updates accounting entries.
create table public.finance_contrats(
 id uuid primary key default gen_random_uuid(),
 entreprise_id uuid not null references public.entreprises(id),
 client_id uuid not null references public.commercial_clients(id),
 nom text not null check(char_length(trim(nom)) between 1 and 150),
 debut date not null,fin date,
 actif boolean not null default true,created_at timestamptz not null default now(),
 check(fin is null or fin>=debut)
);
create unique index finance_contrat_nom on public.finance_contrats(entreprise_id,client_id,lower(nom));
create table public.finance_affectations(
 ecriture_id uuid primary key references public.finance_ecritures(id),
 entreprise_id uuid not null references public.entreprises(id),
 auteur_id uuid not null references public.utilisateurs(id),
 parts jsonb not null default '[]',
 version int not null default 1,
 updated_at timestamptz not null default now()
);
alter table public.finance_contrats enable row level security;
alter table public.finance_affectations enable row level security;
revoke all on public.finance_contrats,public.finance_affectations from public,anon,authenticated;
grant select on public.finance_contrats,public.finance_affectations to authenticated;
grant insert(entreprise_id,client_id,nom,debut,fin) on public.finance_contrats to authenticated;
grant update(actif) on public.finance_contrats to authenticated;
grant insert(ecriture_id,entreprise_id,auteur_id,parts),update(parts) on public.finance_affectations to authenticated;
create policy finance_contrats_lecture on public.finance_contrats for select to authenticated using(revictus_private.commercial_admin(entreprise_id));
create policy finance_contrats_creation on public.finance_contrats for insert to authenticated with check(revictus_private.commercial_admin(entreprise_id) and exists(select 1 from public.commercial_clients c where c.id=client_id and c.entreprise_id=finance_contrats.entreprise_id));
create policy finance_contrats_modification on public.finance_contrats for update to authenticated using(revictus_private.commercial_admin(entreprise_id)) with check(revictus_private.commercial_admin(entreprise_id));
create policy finance_affectations_lecture on public.finance_affectations for select to authenticated using(revictus_private.commercial_admin(entreprise_id));
create policy finance_affectations_creation on public.finance_affectations for insert to authenticated with check(revictus_private.commercial_admin(entreprise_id) and auteur_id=(select auth.uid()));
create policy finance_affectations_modification on public.finance_affectations for update to authenticated using(revictus_private.commercial_admin(entreprise_id)) with check(revictus_private.commercial_admin(entreprise_id));
create function revictus_private.finance_affectation_verifier() returns trigger language plpgsql set search_path='' as $$
declare e public.finance_ecritures%rowtype; c public.finance_contrats%rowtype; l jsonb; n integer; total integer:=0; ids uuid[]:='{}'; cid uuid;
begin
 if not revictus_private.commercial_admin(new.entreprise_id) then raise exception 'Accès refusé';end if;
 select * into e from public.finance_ecritures where id=new.ecriture_id and entreprise_id=new.entreprise_id;
 if not found or not exists(select 1 from jsonb_array_elements(e.lignes) x where x->>'compte' ~ '^[67]') then raise exception 'Écriture de résultat requise';end if;
 if jsonb_typeof(new.parts)<>'array' or jsonb_array_length(new.parts)>50 then raise exception 'Répartition invalide';end if;
 for l in select value from jsonb_array_elements(new.parts) loop
  if jsonb_typeof(l)<>'object' or coalesce(l->>'bps','') !~ '^[0-9]{1,5}$' or coalesce(l->>'contrat_id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception 'Part non valide';end if;
  n:=(l->>'bps')::int;cid:=(l->>'contrat_id')::uuid;
  if n<1 or n>10000 or cid=any(ids) then raise exception 'Part en double ou non valide';end if;
  ids:=array_append(ids,cid);total:=total+n;
  if total>10000 then raise exception 'Répartition supérieure à 100 %%';end if;
  select * into c from public.finance_contrats where id=cid and entreprise_id=new.entreprise_id;
  if not found or (e.client_id is not null and e.client_id<>c.client_id) or e.jour<c.debut or (c.fin is not null and e.jour>c.fin) then raise exception 'Contrat incompatible avec l’écriture';end if;
 end loop;
 if tg_op='UPDATE' then new.version:=old.version+1;new.auteur_id:=auth.uid();end if;
 new.updated_at:=now();return new;
end;$$;
revoke all on function revictus_private.finance_affectation_verifier() from public,anon,authenticated;
create trigger finance_affectation_verifier before insert or update on public.finance_affectations for each row execute function revictus_private.finance_affectation_verifier();
