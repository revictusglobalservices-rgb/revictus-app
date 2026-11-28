-- Finance phase 1: preliminary double-entry ledger, MGA functional currency.
create table public.finance_comptes(
 entreprise_id uuid not null references public.entreprises(id),
 code text not null check(code ~ '^[1-7][0-9]{1,11}$'),
 libelle text not null check(char_length(trim(libelle)) between 1 and 150),
 devise text check(devise in ('MGA','EUR','USD','CHF','CAD')),
 created_at timestamptz not null default now(),
 primary key(entreprise_id,code),
 check((devise is null and code not like '512%' and code not like '53%') or (devise is not null and (code like '512%' or code like '53%')))
);
create table public.finance_ecritures(
 id uuid primary key default gen_random_uuid(),
 entreprise_id uuid not null references public.entreprises(id),
 auteur_id uuid not null references public.utilisateurs(id),
 jour date not null,
 journal text not null check(journal in ('VE','AC','BQ','CA','OD')),
 libelle text not null check(char_length(trim(libelle)) between 1 and 300),
 devise text not null check(devise in ('MGA','EUR','USD','CHF','CAD')),
 montant_devise numeric(20,2) not null check(montant_devise>0),
 taux numeric(18,8) not null check(taux>0 and (devise<>'MGA' or taux=1)),
 source_type text not null default 'manuel' check(source_type in ('manuel','facture','avoir','reglement')),
 source_id uuid,
 facture_id uuid references public.commercial_documents(id),
 client_id uuid references public.commercial_clients(id),
 compte_debit text,compte_credit text,compte_tresorerie text,
 lignes jsonb not null default '[]',
 total_debit numeric(20,2) not null default 0,
 total_credit numeric(20,2) not null default 0,
 created_at timestamptz not null default now(),
 check((source_type='manuel' and source_id is null) or (source_type<>'manuel' and source_id is not null)),
 check(total_debit>0 and total_debit=total_credit)
);
create unique index finance_source_unique on public.finance_ecritures(entreprise_id,source_type,source_id) where source_id is not null;
create index finance_ecriture_periode on public.finance_ecritures(entreprise_id,jour);
alter table public.finance_comptes enable row level security;
alter table public.finance_ecritures enable row level security;
revoke all on public.finance_comptes,public.finance_ecritures from public,anon,authenticated;
grant select on public.finance_comptes,public.finance_ecritures to authenticated;
grant insert(entreprise_id,code,libelle,devise) on public.finance_comptes to authenticated;
grant insert(entreprise_id,auteur_id,jour,journal,libelle,devise,montant_devise,taux,source_type,source_id,compte_debit,compte_credit,compte_tresorerie,client_id) on public.finance_ecritures to authenticated;
create policy finance_comptes_lecture on public.finance_comptes for select to authenticated using(revictus_private.commercial_admin(entreprise_id));
create policy finance_comptes_creation on public.finance_comptes for insert to authenticated with check(revictus_private.commercial_admin(entreprise_id));
create policy finance_ecritures_lecture on public.finance_ecritures for select to authenticated using(revictus_private.commercial_admin(entreprise_id));
create policy finance_ecritures_creation on public.finance_ecritures for insert to authenticated with check(revictus_private.commercial_admin(entreprise_id) and auteur_id=(select auth.uid()));
-- Starter subset; additional accounts are administrator-configurable.
insert into public.finance_comptes(entreprise_id,code,libelle,devise)
select e.id,v.code,v.libelle,v.devise from public.entreprises e cross join (values
 ('101','Capital',null),('401','Fournisseurs',null),('411','Clients',null),('421','Rémunérations dues',null),('431','Organismes sociaux',null),('447','Autres impôts et taxes',null),('512001','Banque MGA','MGA'),('530001','Caisse MGA','MGA'),('604','Prestations achetées',null),('606','Fournitures',null),('611','Sous-traitance',null),('613','Locations',null),('615','Entretien et maintenance',null),('616','Assurances',null),('622','Honoraires',null),('623','Publicité',null),('625','Déplacements',null),('626','Télécommunications',null),('627','Frais bancaires',null),('635','Impôts et taxes',null),('641','Rémunérations du personnel',null),('645','Cotisations sociales',null),('651','Logiciels et licences',null),('666','Pertes de change',null),('706','Prestations de services',null),('766','Gains de change',null)
) as v(code,libelle,devise);
create function revictus_private.finance_ligne(c text,d numeric,k numeric) returns jsonb language sql immutable set search_path='' as $$ select jsonb_build_object('compte',c,'debit',d,'credit',k) $$;
revoke all on function revictus_private.finance_ligne(text,numeric,numeric) from public,anon,authenticated;
create function revictus_private.finance_preparer() returns trigger language plpgsql security definer set search_path='' as $$
declare doc public.commercial_documents%rowtype; inv public.commercial_documents%rowtype; pay public.commercial_reglements%rowtype; original public.finance_ecritures%rowtype;
 val numeric; portage numeric; cumul numeric; deja numeric; diff numeric; l jsonb; acc public.finance_comptes%rowtype;
begin
 if not revictus_private.commercial_admin(new.entreprise_id) or new.auteur_id<>auth.uid() then raise exception 'Accès refusé';end if;
 if new.source_type='manuel' then
  if new.jour>(now() at time zone 'Indian/Antananarivo')::date or new.compte_debit is null or new.compte_credit is null or new.compte_debit=new.compte_credit or new.compte_debit='411' or new.compte_credit='411' then raise exception 'Écriture manuelle non valide';end if;
  if new.client_id is not null and not exists(select 1 from public.commercial_clients c where c.id=new.client_id and c.entreprise_id=new.entreprise_id) then raise exception 'Client non valide';end if;
  val:=round(new.montant_devise*new.taux,2);
  new.lignes:=jsonb_build_array(revictus_private.finance_ligne(new.compte_debit,val,0),revictus_private.finance_ligne(new.compte_credit,0,val));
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
revoke all on function revictus_private.finance_preparer() from public,anon,authenticated;
create trigger finance_preparer before insert on public.finance_ecritures for each row execute function revictus_private.finance_preparer();
