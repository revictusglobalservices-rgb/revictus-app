-- CRM B2B: empty initial dataset, isolated by enterprise.
create table public.crm_prospects (
 id uuid primary key default gen_random_uuid(),
 entreprise_id uuid not null references public.entreprises(id),
 auteur_id uuid not null default auth.uid() references public.utilisateurs(id),
 nom text not null check(char_length(trim(nom)) between 1 and 160),
 contact text not null default '' check(char_length(contact)<=160),
 email text not null default '' check(char_length(email)<=160),
 ville text not null default '' check(char_length(ville)<=160),
 secteur text not null default '' check(char_length(secteur)<=160),
 source text not null default '' check(char_length(source)<=160),
 service text not null default '' check(char_length(service)<=160),
 responsable text not null default '' check(char_length(responsable)<=160),
 stage text not null default 'À prospecter' check(stage in ('À prospecter','Contacté','Qualifié','Rendez-vous','Proposition','Gagné','Perdu')),
 montant numeric(14,2) not null default 0 check(montant between 0 and 999999999),
 devise text not null default 'EUR' check(devise in ('EUR','USD','MGA','CHF','CAD')),
 note text not null default '' check(char_length(note)<=3000),
 created_at timestamptz not null default now(),
 unique(entreprise_id,id)
);
create table public.crm_activites (
 id uuid primary key default gen_random_uuid(),
 entreprise_id uuid not null references public.entreprises(id),
 auteur_id uuid not null default auth.uid() references public.utilisateurs(id),
 pid uuid not null,
 type text not null check(type in ('E-mail','Appel','Rendez-vous','WhatsApp','LinkedIn','Autre')),
 objet text not null check(char_length(trim(objet)) between 1 and 200),
 date date not null,
 done boolean not null default false,
 created_at timestamptz not null default now(),
 foreign key(entreprise_id,pid) references public.crm_prospects(entreprise_id,id)
);
create index crm_prospects_auteur on public.crm_prospects(auteur_id);
create index crm_activites_auteur on public.crm_activites(auteur_id);
create index crm_activites_prospect on public.crm_activites(entreprise_id,pid);
create index crm_activites_date on public.crm_activites(entreprise_id,date);
alter table public.crm_prospects enable row level security;
alter table public.crm_activites enable row level security;
revoke all on public.crm_prospects,public.crm_activites from public,anon,authenticated;
grant select on public.crm_prospects,public.crm_activites to authenticated;
grant insert(id,entreprise_id,nom,contact,email,ville,secteur,source,service,responsable,stage,montant,devise,note) on public.crm_prospects to authenticated;
grant update(nom,contact,email,ville,secteur,source,service,responsable,stage,montant,devise,note) on public.crm_prospects to authenticated;
grant insert(id,entreprise_id,pid,type,objet,date,done) on public.crm_activites to authenticated;
grant update(done) on public.crm_activites to authenticated;
create policy crm_prospects_read on public.crm_prospects for select to authenticated using(revictus_private.commercial_admin(entreprise_id));
create policy crm_prospects_create on public.crm_prospects for insert to authenticated with check(revictus_private.commercial_admin(entreprise_id) and auteur_id=(select auth.uid()));
create policy crm_prospects_update on public.crm_prospects for update to authenticated using(revictus_private.commercial_admin(entreprise_id)) with check(revictus_private.commercial_admin(entreprise_id));
create policy crm_activites_read on public.crm_activites for select to authenticated using(revictus_private.commercial_admin(entreprise_id));
create policy crm_activites_create on public.crm_activites for insert to authenticated with check(revictus_private.commercial_admin(entreprise_id) and auteur_id=(select auth.uid()));
create policy crm_activites_update on public.crm_activites for update to authenticated using(revictus_private.commercial_admin(entreprise_id)) with check(revictus_private.commercial_admin(entreprise_id));
