-- Enrichissement des contrats utilisés pour la rentabilité (aucun doublon).
alter table public.finance_contrats
 add column periodicite text check(periodicite in ('ponctuel','mensuel')),
 add column prestation text check(char_length(prestation)<=400),
 add column montant numeric(14,2) check(montant>0 and montant<=999999999),
 add column devise text check(devise in ('EUR','USD','MGA','CHF','CAD')),
 add column premiere_facturation date,
 add column renouvellement date,
 add column preavis_jours integer not null default 30 check(preavis_jours between 0 and 365),
 add column delai_paiement integer not null default 30 check(delai_paiement between 0 and 365),
 add constraint finance_contrats_facturation_complete check (
  (periodicite is null and prestation is null and montant is null and devise is null and premiere_facturation is null)
  or (periodicite is not null and prestation is not null and char_length(trim(prestation))>0 and montant is not null and devise is not null and premiere_facturation is not null and premiere_facturation>=debut and (fin is null or premiere_facturation<=fin))
 ),
 add constraint finance_contrats_renouvellement_date check(renouvellement is null or renouvellement>=debut),
 add constraint finance_contrats_document_fk_key unique(entreprise_id,id,client_id);
grant insert(periodicite,prestation,montant,devise,premiere_facturation,renouvellement,preavis_jours,delai_paiement) on public.finance_contrats to authenticated;
grant update(nom,fin,periodicite,prestation,montant,devise,premiere_facturation,renouvellement,preavis_jours,delai_paiement) on public.finance_contrats to authenticated;
alter table public.commercial_documents add column contrat_id uuid, add column periode_contrat date;
alter table public.commercial_documents add constraint commercial_document_contract_fk foreign key(entreprise_id,contrat_id,client_id) references public.finance_contrats(entreprise_id,id,client_id);
alter table public.commercial_documents add constraint commercial_document_contract_period_check check((contrat_id is null and periode_contrat is null) or (contrat_id is not null and periode_contrat is not null and type='facture' and extract(day from periode_contrat)=1));
create unique index commercial_document_contract_period_unique on public.commercial_documents(contrat_id,periode_contrat) where contrat_id is not null;
grant insert(contrat_id,periode_contrat) on public.commercial_documents to authenticated;
create function public.contrat_preparer_facture(p_id uuid,p_periode date) returns uuid language plpgsql security invoker set search_path='' as $$
declare c public.finance_contrats%rowtype; d uuid; facturation date; aujourd_hui date:=(now() at time zone 'Indian/Antananarivo')::date;
begin
 select * into c from public.finance_contrats where id=p_id for update;
 if not found or not revictus_private.commercial_admin(c.entreprise_id) then raise exception 'Contrat inaccessible';end if;
 if p_periode is null or extract(day from p_periode)<>1 then raise exception 'Période invalide';end if;
 select id into d from public.commercial_documents where contrat_id=c.id and periode_contrat=p_periode and entreprise_id=c.entreprise_id;
 if found then return d;end if;
 if not c.actif or c.periodicite is null or c.premiere_facturation is null or c.montant is null then raise exception 'Contrat non facturable';end if;
 if p_periode<date_trunc('month',c.premiere_facturation::timestamp)::date then raise exception 'Période antérieure au contrat';end if;
 if c.periodicite='ponctuel' and p_periode<>date_trunc('month',c.premiere_facturation::timestamp)::date then raise exception 'Facturation ponctuelle';end if;
 facturation:=p_periode+least(extract(day from c.premiere_facturation)::integer-1,extract(day from (p_periode+interval '1 month - 1 day'))::integer-1);
 if facturation<c.premiere_facturation or facturation>aujourd_hui or (c.fin is not null and facturation>c.fin) then raise exception 'Échéance non facturable';end if;
 insert into public.commercial_documents(entreprise_id,client_id,auteur_id,type,jour,echeance,devise,lignes,notes,contrat_id,periode_contrat)
 values(c.entreprise_id,c.client_id,auth.uid(),'facture',aujourd_hui,aujourd_hui+c.delai_paiement,c.devise,jsonb_build_array(jsonb_build_object('designation',c.prestation||' - '||to_char(p_periode,'MM/YYYY'),'quantite','1','prix',c.montant::text,'taxe','0')),'Contrat : '||c.nom,c.id,p_periode)
 returning id into d;
 return d;
end;$$;
revoke all on function public.contrat_preparer_facture(uuid,date) from public,anon,authenticated;
grant execute on function public.contrat_preparer_facture(uuid,date) to authenticated;
