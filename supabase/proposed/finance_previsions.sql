-- Forecast data is separate from accounting entries and commercial documents.
create table public.finance_prevision_parametres(
 entreprise_id uuid primary key references public.entreprises(id),
 solde_initial numeric(20,2) not null,
 date_solde date not null,
 taux_eur numeric(18,8) check(taux_eur>0), taux_usd numeric(18,8) check(taux_usd>0), taux_chf numeric(18,8) check(taux_chf>0), taux_cad numeric(18,8) check(taux_cad>0),
 updated_at timestamptz not null default now()
);
create table public.finance_previsions(
 id uuid primary key default gen_random_uuid(),
 entreprise_id uuid not null references public.entreprises(id),
 auteur_id uuid not null references public.utilisateurs(id),
 libelle text not null check(char_length(trim(libelle)) between 1 and 200),
 sens text not null check(sens in ('entree','sortie')),
 categorie text not null check(categorie in ('contrat','salaires','charges','investissement','autre')),
 jour date not null,
 recurrence text not null check(recurrence in ('unique','mensuelle')),
 fin date,
 devise text not null check(devise in ('MGA','EUR','USD','CHF','CAD')),
 montant numeric(20,2) not null check(montant>0),
 variable boolean not null default false,
 simulation boolean not null default false,
 actif boolean not null default true,
 created_at timestamptz not null default now(),
 check((recurrence='unique' and fin is null) or (recurrence='mensuelle' and fin is not null and fin>=jour))
);
create index finance_previsions_entreprise on public.finance_previsions(entreprise_id,jour);
alter table public.finance_prevision_parametres enable row level security;
alter table public.finance_previsions enable row level security;
revoke all on public.finance_prevision_parametres,public.finance_previsions from public,anon,authenticated;
grant select,insert,update on public.finance_prevision_parametres to authenticated;
grant select on public.finance_previsions to authenticated;
grant insert(entreprise_id,auteur_id,libelle,sens,categorie,jour,recurrence,fin,devise,montant,variable,simulation) on public.finance_previsions to authenticated;
grant update(actif) on public.finance_previsions to authenticated;
create policy finance_prevision_parametres_lecture on public.finance_prevision_parametres for select to authenticated using(revictus_private.commercial_admin(entreprise_id));
create policy finance_prevision_parametres_creation on public.finance_prevision_parametres for insert to authenticated with check(revictus_private.commercial_admin(entreprise_id));
create policy finance_prevision_parametres_modification on public.finance_prevision_parametres for update to authenticated using(revictus_private.commercial_admin(entreprise_id)) with check(revictus_private.commercial_admin(entreprise_id));
create policy finance_previsions_lecture on public.finance_previsions for select to authenticated using(revictus_private.commercial_admin(entreprise_id));
create policy finance_previsions_creation on public.finance_previsions for insert to authenticated with check(revictus_private.commercial_admin(entreprise_id) and auteur_id=(select auth.uid()));
create policy finance_previsions_modification on public.finance_previsions for update to authenticated using(revictus_private.commercial_admin(entreprise_id)) with check(revictus_private.commercial_admin(entreprise_id));
