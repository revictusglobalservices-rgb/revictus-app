-- Preserve existing gross-basis records; new agreements explicitly choose gross or net.
alter table public.paie_remunerations add column base_convenue text not null default 'brut' check(base_convenue in ('brut','net')),
 add column cnaps text not null default 'a_verifier' check(cnaps in ('a_verifier','non_affilie','affilie')),
 add column sante text not null default 'a_verifier' check(sante in ('a_verifier','non_affilie','affilie'));
alter table public.paie_preparations add column base_convenue text not null default 'brut' check(base_convenue in ('brut','net')),
 add column cnaps text not null default 'a_verifier' check(cnaps in ('a_verifier','non_affilie','affilie')),
 add column sante text not null default 'a_verifier' check(sante in ('a_verifier','non_affilie','affilie')),
 add column net_convenu numeric(18,2);
alter table public.paie_preparations alter column brut drop not null;
grant insert(base_convenue,cnaps,sante),update(base_convenue,cnaps,sante) on public.paie_remunerations to authenticated;
create or replace function revictus_private.paie_calcul() returns trigger language plpgsql set search_path='' as $$
declare r public.paie_remunerations%rowtype;
begin
 if not revictus_private.commercial_admin(new.entreprise_id) then raise exception 'Accès refusé';end if;
 if new.mois>date_trunc('month',now() at time zone 'Indian/Antananarivo')::date then raise exception 'Mois futur';end if;
 if not exists(select 1 from public.utilisateurs u where u.id=new.utilisateur_id and u.entreprise_id=new.entreprise_id) then raise exception 'Collaborateur non valide';end if;
 if tg_op='INSERT' then
  select * into r from public.paie_remunerations where utilisateur_id=new.utilisateur_id and entreprise_id=new.entreprise_id and mois_effet<=new.mois order by mois_effet desc limit 1;
  if not found then raise exception 'Rémunération à paramétrer';end if;
  new.remuneration_id:=r.id;new.mode:=r.mode;new.taux_base:=r.montant;new.base_convenue:=r.base_convenue;new.cnaps:=r.cnaps;new.sante:=r.sante;new.version:=1;
 else
  new.version:=old.version+1;
 end if;
 new.base:=case when new.mode='mensuel' then new.taux_base else round(new.taux_base*new.minutes_valides/60,2) end;
 -- Variables are interpreted in the same basis as the agreed remuneration.
 new.net_convenu:=null;
 if new.base_convenue='net' then
  new.net_convenu:=new.base+new.primes+new.heures_sup+new.indemnites-new.absence;
  if new.net_convenu<0 then raise exception 'Net convenu négatif';end if;
  if new.cotisations_salariales is null or new.irsa is null or new.autres_retenues is null then
   new.brut:=null;new.net_estime:=null;
  else
   new.brut:=new.net_convenu+new.cotisations_salariales+new.irsa+new.autres_retenues;
   new.net_estime:=new.net_convenu;
  end if;
 else
  new.brut:=new.base+new.primes+new.heures_sup+new.indemnites-new.absence;
  if new.brut<0 then raise exception 'Brut négatif';end if;
  new.net_estime:=case when new.cotisations_salariales is null or new.irsa is null or new.autres_retenues is null then null else new.brut-new.cotisations_salariales-new.irsa-new.autres_retenues end;
  if new.net_estime<0 then raise exception 'Net négatif';end if;
 end if;
 new.cout_estime:=case when new.brut is null or new.cotisations_patronales is null then null else new.brut+new.cotisations_patronales end;
 if new.statut='a_controler' and (new.net_estime is null or new.cout_estime is null or char_length(trim(new.notes))=0) then raise exception 'Renseigner les retenues et le contrôle';end if;
 new.updated_at:=now();return new;
end;$$;

