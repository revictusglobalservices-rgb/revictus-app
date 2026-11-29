-- Records actual settlements, without initiating transfers.
alter table public.paie_preparations add column echeance_paie date;
grant insert(echeance_paie),update(echeance_paie) on public.paie_preparations to authenticated;
create table public.paie_reglements(
 id uuid primary key default gen_random_uuid(),
 entreprise_id uuid not null references public.entreprises(id),
 auteur_id uuid not null references public.utilisateurs(id),
 preparation_id uuid references public.paie_preparations(id),
 prestation_id uuid references public.paie_prestations(id),
 jour date not null,
 montant numeric(18,2) not null check(montant>0),
 devise text not null check(devise in ('MGA','EUR','USD','CHF','CAD')),
 mode text not null check(mode in ('virement','especes','carte','autre')),
 reference text not null check(char_length(trim(reference)) between 1 and 250),
 created_at timestamptz not null default now(),
 check((preparation_id is null)<>(prestation_id is null))
);
create unique index paie_reglements_salaire_ref on public.paie_reglements(preparation_id,reference) where preparation_id is not null;
create unique index paie_reglements_prestation_ref on public.paie_reglements(prestation_id,reference) where prestation_id is not null;
alter table public.paie_reglements enable row level security;
revoke all on public.paie_reglements from public,anon,authenticated;
grant select on public.paie_reglements to authenticated;
grant insert(entreprise_id,auteur_id,preparation_id,prestation_id,jour,montant,mode,reference) on public.paie_reglements to authenticated;
create policy paie_reglements_lecture on public.paie_reglements for select to authenticated using(revictus_private.commercial_admin(entreprise_id));
create policy paie_reglements_creation on public.paie_reglements for insert to authenticated with check(revictus_private.commercial_admin(entreprise_id) and auteur_id=(select auth.uid()));
create function revictus_private.paie_reglement_verifier() returns trigger language plpgsql security definer set search_path='' as $$
declare p public.paie_preparations%rowtype; f public.paie_prestations%rowtype; solde numeric; paye numeric;
begin
 if not revictus_private.commercial_admin(new.entreprise_id) or new.auteur_id<>auth.uid() or new.jour>(now() at time zone 'Indian/Antananarivo')::date then raise exception 'Paiement non valide';end if;
 if new.preparation_id is not null then
  select * into p from public.paie_preparations where id=new.preparation_id and entreprise_id=new.entreprise_id for update;
  if not found or p.statut<>'a_controler' or p.net_estime is null or p.cout_estime is null or new.jour<p.mois then raise exception 'Préparation complète à contrôler requise';end if;
  new.devise:='MGA';solde:=p.net_estime;
  select coalesce(sum(montant),0) into paye from public.paie_reglements where preparation_id=p.id;
 else
  select * into f from public.paie_prestations where id=new.prestation_id and entreprise_id=new.entreprise_id for update;
  if not found or new.jour<f.jour then raise exception 'Facture non valide';end if;
  new.devise:=f.devise;solde:=f.montant;
  select coalesce(sum(montant),0) into paye from public.paie_reglements where prestation_id=f.id;
 end if;
 if new.montant+paye>solde then raise exception 'Montant supérieur au solde';end if;
 return new;
end;$$;
revoke all on function revictus_private.paie_reglement_verifier() from public,anon,authenticated;
create trigger paie_reglement_verifier before insert on public.paie_reglements for each row execute function revictus_private.paie_reglement_verifier();
create function revictus_private.paie_preparation_reglee() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select 1 from public.paie_reglements where preparation_id=old.id) then raise exception 'Préparation avec paiement enregistré ; correction à traiter avec le comptable';end if;
 return new;
end;$$;
revoke all on function revictus_private.paie_preparation_reglee() from public,anon,authenticated;
create trigger a_paie_preparation_reglee before update on public.paie_preparations for each row execute function revictus_private.paie_preparation_reglee();
alter table public.finance_ecritures drop constraint finance_ecritures_source_type_check;
alter table public.finance_ecritures add constraint finance_ecritures_source_type_check check(source_type in ('manuel','facture','avoir','reglement','prestation','prestation_reglement'));
alter table public.finance_ecritures add column prestation_id uuid references public.paie_prestations(id);
create or replace function revictus_private.finance_preparer() returns trigger language plpgsql security definer set search_path='' as $$
declare prest public.paie_prestations%rowtype; reg public.paie_reglements%rowtype; doc public.commercial_documents%rowtype; inv public.commercial_documents%rowtype; pay public.commercial_reglements%rowtype; original public.finance_ecritures%rowtype;
 val numeric; portage numeric; cumul numeric; deja numeric; diff numeric; l jsonb; acc public.finance_comptes%rowtype;
begin
 if not revictus_private.commercial_admin(new.entreprise_id) or new.auteur_id<>auth.uid() then raise exception 'Accès refusé';end if;
 if new.source_type='manuel' then
  if new.jour>(now() at time zone 'Indian/Antananarivo')::date or new.compte_debit is null or new.compte_credit is null or new.compte_debit=new.compte_credit or new.compte_debit='411' or new.compte_credit='411' then raise exception 'Écriture manuelle non valide';end if;
  if new.client_id is not null and not exists(select 1 from public.commercial_clients c where c.id=new.client_id and c.entreprise_id=new.entreprise_id) then raise exception 'Client non valide';end if;
  val:=round(new.montant_devise*new.taux,2);
  new.lignes:=jsonb_build_array(revictus_private.finance_ligne(new.compte_debit,val,0),revictus_private.finance_ligne(new.compte_credit,0,val));
 elsif new.source_type in ('prestation','prestation_reglement') then
  if new.source_type='prestation' then
   select * into prest from public.paie_prestations where id=new.source_id and entreprise_id=new.entreprise_id;
   if not found then raise exception 'Facture prestataire inconnue';end if;
   if new.compte_debit is null or new.compte_debit not like '6%' or new.compte_debit like '64%' or new.compte_debit in ('666') then raise exception 'Compte de charge prestataire requis';end if;
   if new.client_id is not null and not exists(select 1 from public.commercial_clients c where c.id=new.client_id and c.entreprise_id=new.entreprise_id) then raise exception 'Client non valide';end if;
   new.prestation_id:=prest.id;new.jour:=prest.jour;new.devise:=prest.devise;new.montant_devise:=prest.montant;new.libelle:='Prestation '||prest.reference;new.journal:='AC';
   val:=round(new.montant_devise*new.taux,2);
   new.lignes:=jsonb_build_array(revictus_private.finance_ligne(new.compte_debit,val,0),revictus_private.finance_ligne('401',0,val));
  else
   select * into reg from public.paie_reglements where id=new.source_id and entreprise_id=new.entreprise_id and prestation_id is not null;
   if not found then raise exception 'Règlement prestataire inconnu';end if;
   select * into prest from public.paie_prestations where id=reg.prestation_id and entreprise_id=new.entreprise_id for update;
   if not found then raise exception 'Facture prestataire inconnue';end if;
   select * into original from public.finance_ecritures where entreprise_id=new.entreprise_id and source_type='prestation' and source_id=prest.id;
   if not found then raise exception 'Valider la facture fournisseur en premier';end if;
   new.prestation_id:=prest.id;new.client_id:=original.client_id;new.jour:=reg.jour;new.devise:=prest.devise;new.montant_devise:=reg.montant;new.libelle:='Règlement prestation '||prest.reference;new.journal:=case when reg.mode='especes' then 'CA' else 'BQ' end;
   select coalesce(sum(montant_devise),0) into cumul from public.finance_ecritures where entreprise_id=new.entreprise_id and prestation_id=prest.id and source_type='prestation_reglement';
   select coalesce(sum((x->>'debit')::numeric),0) into deja from public.finance_ecritures f cross join lateral jsonb_array_elements(f.lignes) x where f.entreprise_id=new.entreprise_id and f.prestation_id=prest.id and f.source_type='prestation_reglement' and x->>'compte'='401';
   if cumul+new.montant_devise>prest.montant then raise exception 'Solde prestataire insuffisant';end if;
   portage:=round((cumul+new.montant_devise)*original.taux,2)-deja;
   select * into acc from public.finance_comptes where entreprise_id=new.entreprise_id and code=new.compte_tresorerie and devise=new.devise;
   if not found or (reg.mode='especes' and acc.code not like '53%') or (reg.mode<>'especes' and acc.code not like '512%') then raise exception 'Compte de trésorerie de même devise requis';end if;
   val:=round(new.montant_devise*new.taux,2);diff:=val-portage;
   new.lignes:=jsonb_build_array(revictus_private.finance_ligne('401',portage,0),revictus_private.finance_ligne(acc.code,0,val));
   if diff>0 then new.lignes:=new.lignes||jsonb_build_array(revictus_private.finance_ligne('666',diff,0));elsif diff<0 then new.lignes:=new.lignes||jsonb_build_array(revictus_private.finance_ligne('766',0,-diff));end if;
  end if;
 else
  if new.source_type='reglement' then
   select * into pay from public.commercial_reglements where id=new.source_id and entreprise_id=new.entreprise_id;
   if not found then raise exception 'Règlement inconnu';end if;
   select * into inv from public.commercial_documents where id=pay.facture_id and entreprise_id=new.entreprise_id and statut='emis' and type='facture' for update;
   if not found then raise exception 'Facture inconnue';end if;
   new.facture_id:=inv.id;new.client_id:=inv.client_id;new.jour:=pay.jour;new.devise:=inv.devise;new.montant_devise:=pay.montant;new.libelle:='Règlement '||inv.numero;new.journal:=case when pay.mode='especes' then 'CA' else 'BQ' end;
  else
   select * into doc from public.commercial_documents where id=new.source_id and entreprise_id=new.entreprise_id and statut='emis' and type=new.source_type;
   if not found then raise exception 'Document non émis';end if;
   new.client_id:=doc.client_id;new.jour:=doc.jour;new.devise:=doc.devise;new.montant_devise:=doc.total_ttc;new.libelle:=doc.numero;new.journal:='VE';
   if new.source_type='facture' then
    new.facture_id:=doc.id;val:=round(new.montant_devise*new.taux,2);
    new.lignes:=jsonb_build_array(revictus_private.finance_ligne('411',val,0),revictus_private.finance_ligne('706',0,val));
   else
    select * into inv from public.commercial_documents where id=doc.source_id and entreprise_id=new.entreprise_id and statut='emis' and type='facture' for update;
    if not found then raise exception 'Facture source inconnue';end if;new.facture_id:=inv.id;
   end if;
  end if;
  if new.source_type in ('avoir','reglement') then
   select * into original from public.finance_ecritures where entreprise_id=new.entreprise_id and source_type='facture' and source_id=inv.id;
   if not found then raise exception 'Valider la facture en premier';end if;
   -- Allocation cumulative at original invoice carrying rate, including rounding residue.
   select coalesce(sum(montant_devise),0) into cumul from public.finance_ecritures where entreprise_id=new.entreprise_id and facture_id=inv.id and source_type in ('avoir','reglement');
   select coalesce(sum((x->>'credit')::numeric),0) into deja from public.finance_ecritures f cross join lateral jsonb_array_elements(f.lignes) x where f.entreprise_id=new.entreprise_id and f.facture_id=inv.id and f.source_type in ('avoir','reglement') and x->>'compte'='411';
   if cumul+new.montant_devise>inv.total_ttc then raise exception 'Solde comptable insuffisant';end if;
   portage:=round((cumul+new.montant_devise)*original.taux,2)-deja;
   if new.source_type='avoir' then
    new.taux:=original.taux;new.lignes:=jsonb_build_array(revictus_private.finance_ligne('706',portage,0),revictus_private.finance_ligne('411',0,portage));
   else
    select * into acc from public.finance_comptes where entreprise_id=new.entreprise_id and code=new.compte_tresorerie and devise=new.devise;
    if not found or (pay.mode='especes' and acc.code not like '53%') or (pay.mode<>'especes' and acc.code not like '512%') then raise exception 'Compte de trésorerie de même devise requis';end if;
    val:=round(new.montant_devise*new.taux,2);diff:=val-portage;
    new.lignes:=jsonb_build_array(revictus_private.finance_ligne(acc.code,val,0),revictus_private.finance_ligne('411',0,portage));
    if diff>0 then new.lignes:=new.lignes||jsonb_build_array(revictus_private.finance_ligne('766',0,diff));elsif diff<0 then new.lignes:=new.lignes||jsonb_build_array(revictus_private.finance_ligne('666',-diff,0));end if;
   end if;
  end if;
 end if;
 if new.taux<=0 or (new.devise='MGA' and new.taux<>1) then raise exception 'Taux non valide';end if;
 new.total_debit:=0;new.total_credit:=0;
 for l in select value from jsonb_array_elements(new.lignes) loop
  select * into acc from public.finance_comptes where entreprise_id=new.entreprise_id and code=l->>'compte';
  if not found or (acc.devise is not null and acc.devise<>new.devise) then raise exception 'Compte non valide';end if;
  if (l->>'debit')::numeric<0 or (l->>'credit')::numeric<0 or ((l->>'debit')::numeric=0 and (l->>'credit')::numeric=0) or ((l->>'debit')::numeric>0 and (l->>'credit')::numeric>0) then raise exception 'Ligne non valide';end if;
  new.total_debit:=new.total_debit+(l->>'debit')::numeric;new.total_credit:=new.total_credit+(l->>'credit')::numeric;
 end loop;
 if new.total_debit<>new.total_credit then raise exception 'Écriture non équilibrée';end if;
 return new;
end;$$;

