-- First payroll phase: confidential preparation, no official payslip or automatic accounting.
create table public.paie_remunerations(
 id uuid primary key default gen_random_uuid(),
 entreprise_id uuid not null references public.entreprises(id),
 utilisateur_id uuid not null references public.utilisateurs(id),
 auteur_id uuid not null references public.utilisateurs(id),
 mois_effet date not null check(extract(day from mois_effet)=1),
 mode text not null check(mode in ('mensuel','horaire')),
 montant numeric(18,2) not null check(montant>0),
 created_at timestamptz not null default now(),
 unique(utilisateur_id,mois_effet)
);
create table public.paie_preparations(
 id uuid primary key default gen_random_uuid(),
 entreprise_id uuid not null references public.entreprises(id),
 utilisateur_id uuid not null references public.utilisateurs(id),
 auteur_id uuid not null references public.utilisateurs(id),
 mois date not null check(extract(day from mois)=1),
 remuneration_id uuid not null references public.paie_remunerations(id),
 mode text not null check(mode in ('mensuel','horaire')),
 taux_base numeric(18,2) not null,
 minutes_valides integer not null check(minutes_valides between 0 and 60000),
 primes numeric(18,2) not null default 0 check(primes>=0),
 heures_sup numeric(18,2) not null default 0 check(heures_sup>=0),
 absence numeric(18,2) not null default 0 check(absence>=0),
 indemnites numeric(18,2) not null default 0 check(indemnites>=0),
 cotisations_salariales numeric(18,2) check(cotisations_salariales>=0),
 irsa numeric(18,2) check(irsa>=0),
 autres_retenues numeric(18,2) check(autres_retenues>=0),
 cotisations_patronales numeric(18,2) check(cotisations_patronales>=0),
 notes text not null default '' check(char_length(notes)<=3000),
 base numeric(18,2) not null default 0,
 brut numeric(18,2) not null default 0,
 net_estime numeric(18,2),
 cout_estime numeric(18,2),
 statut text not null default 'brouillon' check(statut in ('brouillon','a_controler')),
 version int not null default 1,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(utilisateur_id,mois)
);
alter table public.paie_remunerations enable row level security;
alter table public.paie_preparations enable row level security;
revoke all on public.paie_remunerations,public.paie_preparations from public,anon,authenticated;
grant select on public.paie_remunerations,public.paie_preparations to authenticated;
grant insert(entreprise_id,utilisateur_id,auteur_id,mois_effet,mode,montant) on public.paie_remunerations to authenticated;
grant insert(entreprise_id,utilisateur_id,auteur_id,mois,minutes_valides,primes,heures_sup,absence,indemnites,cotisations_salariales,irsa,autres_retenues,cotisations_patronales,notes,statut) on public.paie_preparations to authenticated;
grant update(minutes_valides,primes,heures_sup,absence,indemnites,cotisations_salariales,irsa,autres_retenues,cotisations_patronales,notes,statut) on public.paie_preparations to authenticated;
create policy paie_remunerations_lecture on public.paie_remunerations for select to authenticated using(revictus_private.commercial_admin(entreprise_id));
create policy paie_remunerations_creation on public.paie_remunerations for insert to authenticated with check(revictus_private.commercial_admin(entreprise_id) and auteur_id=(select auth.uid()) and exists(select 1 from public.utilisateurs u where u.id=utilisateur_id and u.entreprise_id=paie_remunerations.entreprise_id and u.statut='actif' and u.deleted_at is null));
create policy paie_preparations_lecture on public.paie_preparations for select to authenticated using(revictus_private.commercial_admin(entreprise_id));
create policy paie_preparations_creation on public.paie_preparations for insert to authenticated with check(revictus_private.commercial_admin(entreprise_id) and auteur_id=(select auth.uid()));
create policy paie_preparations_modification on public.paie_preparations for update to authenticated using(revictus_private.commercial_admin(entreprise_id)) with check(revictus_private.commercial_admin(entreprise_id));
create function revictus_private.paie_calcul() returns trigger language plpgsql set search_path='' as $$
declare r public.paie_remunerations%rowtype;
begin
 if not revictus_private.commercial_admin(new.entreprise_id) then raise exception 'Accès refusé';end if;
 if new.mois>date_trunc('month',now() at time zone 'Indian/Antananarivo')::date then raise exception 'Mois futur';end if;
 if not exists(select 1 from public.utilisateurs u where u.id=new.utilisateur_id and u.entreprise_id=new.entreprise_id) then raise exception 'Collaborateur non valide';end if;
 if tg_op='INSERT' then
  select * into r from public.paie_remunerations where utilisateur_id=new.utilisateur_id and entreprise_id=new.entreprise_id and mois_effet<=new.mois order by mois_effet desc limit 1;
  if not found then raise exception 'Rémunération à paramétrer';end if;
  new.remuneration_id:=r.id;new.mode:=r.mode;new.taux_base:=r.montant;new.version:=1;
 else
  new.version:=old.version+1;
 end if;
 new.base:=case when new.mode='mensuel' then new.taux_base else round(new.taux_base*new.minutes_valides/60,2) end;
 new.brut:=new.base+new.primes+new.heures_sup+new.indemnites-new.absence;
 if new.brut<0 then raise exception 'Brut négatif';end if;
 new.net_estime:=case when new.cotisations_salariales is null or new.irsa is null or new.autres_retenues is null then null else new.brut-new.cotisations_salariales-new.irsa-new.autres_retenues end;
 if new.net_estime<0 then raise exception 'Net négatif';end if;
 new.cout_estime:=case when new.cotisations_patronales is null then null else new.brut+new.cotisations_patronales end;
 if new.statut='a_controler' and (new.net_estime is null or new.cout_estime is null or char_length(trim(new.notes))=0) then raise exception 'Renseigner les retenues et le contrôle';end if;
 new.updated_at:=now();return new;
end;$$;
revoke all on function revictus_private.paie_calcul() from public,anon,authenticated;
create trigger paie_calcul before insert or update on public.paie_preparations for each row execute function revictus_private.paie_calcul();

grant update(mode,montant) on public.paie_remunerations to authenticated;
create policy paie_remunerations_modification on public.paie_remunerations for update to authenticated using(revictus_private.commercial_admin(entreprise_id)) with check(revictus_private.commercial_admin(entreprise_id));
create function revictus_private.paie_remuneration_verrouiller() returns trigger language plpgsql set search_path='' as $$
begin
 if not revictus_private.commercial_admin(new.entreprise_id) or exists(select 1 from public.paie_preparations p where p.remuneration_id=old.id) then raise exception 'Rémunération déjà utilisée ; créer une nouvelle période';end if;
 return new;
end;$$;
revoke all on function revictus_private.paie_remuneration_verrouiller() from public,anon,authenticated;
create trigger paie_remuneration_verrouiller before update on public.paie_remunerations for each row execute function revictus_private.paie_remuneration_verrouiller();
