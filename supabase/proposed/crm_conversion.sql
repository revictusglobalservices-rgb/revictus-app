-- Conversion transactionnelle et lien durable, sans génération de facture.
alter table public.commercial_clients add constraint crm_commercial_client_tenant unique(entreprise_id,id);
alter table public.crm_prospects add column client_id uuid;
alter table public.crm_prospects add constraint crm_prospect_client_tenant foreign key(entreprise_id,client_id) references public.commercial_clients(entreprise_id,id);
alter table public.crm_prospects add constraint crm_client_gagne check(client_id is null or stage='Gagné');
create index crm_prospect_client_idx on public.crm_prospects(entreprise_id,client_id) where client_id is not null;
grant update(client_id) on public.crm_prospects to authenticated;
create function public.crm_convertir(p_id uuid,p_adresse text,p_pays text) returns uuid language plpgsql security invoker set search_path='' as $$
declare p public.crm_prospects%rowtype; c uuid; n int;
begin
 select * into p from public.crm_prospects where id=p_id for update;
 if not found or not revictus_private.commercial_admin(p.entreprise_id) then raise exception 'Prospect inaccessible';end if;
 if p.client_id is not null then return p.client_id;end if;
 if char_length(coalesce(p_adresse,''))>1000 or char_length(coalesce(p_pays,''))>100 then raise exception 'Coordonnées trop longues';end if;
 -- Sérialiser les conversions CRM de la même entreprise. Ne réutiliser aucun client sans validation.
 perform pg_advisory_xact_lock(hashtextextended(p.entreprise_id::text,20261130));
 select count(*) into n from public.commercial_clients where entreprise_id=p.entreprise_id and (lower(trim(nom))=lower(trim(p.nom)) or (p.email<>'' and lower(trim(email))=lower(trim(p.email))));
 if n>0 then raise exception 'Client existant : vérifiez la gestion commerciale avant conversion';end if;
 insert into public.commercial_clients(entreprise_id,nom,email,adresse,pays,devise) values(p.entreprise_id,p.nom,p.email,coalesce(p_adresse,''),coalesce(p_pays,''),p.devise) returning id into c;
 update public.crm_prospects set client_id=c,stage='Gagné' where id=p.id and entreprise_id=p.entreprise_id;
 return c;
end;$$;
revoke all on function public.crm_convertir(uuid,text,text) from public,anon,authenticated;
grant execute on function public.crm_convertir(uuid,text,text) to authenticated;
