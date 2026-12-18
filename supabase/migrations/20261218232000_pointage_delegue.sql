create table public.pointages_delegues (
  id bigint generated always as identity primary key,
  collaborateur_id uuid not null references public.utilisateurs(id),
  auteur_id uuid not null references public.utilisateurs(id),
  action text not null,
  horodatage timestamptz not null
);
alter table public.pointages_delegues enable row level security;
revoke all on public.pointages_delegues from public, anon, authenticated;

create function public.pointer_pour_collaborateur(p_cible uuid, p_action text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  acteur public.utilisateurs;
  cible public.utilisateurs;
  fixe public.pointages;
  pause_active public.pauses;
  session_active uuid;
  instant timestamptz;
  jour date;
  flexible boolean;
  actions text[];
  historique jsonb;
begin
  select * into acteur from public.utilisateurs where id = auth.uid();
  if not found or acteur.role <> 'admin' or acteur.statut <> 'actif' or acteur.deleted_at is not null then
    raise exception 'Action réservée aux administrateurs actifs.';
  end if;

  select * into cible from public.utilisateurs where id = p_cible
    and entreprise_id = acteur.entreprise_id and role = 'collaborateur'
    and statut = 'actif' and deleted_at is null for update;
  if not found then raise exception 'Collaborateur indisponible.'; end if;

  instant := clock_timestamp();
  jour := (instant at time zone 'Indian/Antananarivo')::date;
  flexible := cible.mode_pointage = 'flexible' and coalesce(cible.flexible_depuis <= jour, false);

  select * into fixe from public.pointages where utilisateur_id = p_cible
    and statut = 'ouvert' and check_in is not null order by date desc limit 1 for update;
  if fixe.id is not null then
    select * into pause_active from public.pauses where pointage_id = fixe.id and fin is null
      order by debut desc limit 1 for update;
  end if;
  select id into session_active from public.pointages_flexibles where utilisateur_id = p_cible
    and fin is null for update;

  if session_active is not null then
    actions := array['session_fin'];
  elsif fixe.id is not null then
    if pause_active.id is not null then
      actions := array[case pause_active.type when 'pause_dejeuner' then 'dejeuner_fin' else 'pause_fin' end];
    elsif flexible then
      actions := array['depart'];
    else
      actions := array['dejeuner_debut','pause_debut','depart'];
    end if;
  elsif flexible then
    actions := array['session_debut'];
  elsif exists(select 1 from public.pointages where utilisateur_id = p_cible and date = jour) then
    actions := array[]::text[];
  else
    actions := array['arrivee'];
  end if;

  if p_action is not null then
    if not (p_action = any(actions)) then raise exception 'Le pointage a changé. Actualisez la fiche.'; end if;
    case p_action
      when 'session_debut' then
        insert into public.pointages_flexibles(utilisateur_id, debut) values (p_cible, instant);
      when 'session_fin' then
        update public.pointages_flexibles set fin = instant where id = session_active and fin is null;
      when 'arrivee' then
        insert into public.pointages(utilisateur_id, date, check_in, statut) values (p_cible, jour, instant, 'ouvert');
      when 'depart' then
        update public.pointages set check_out = instant, statut = 'ferme',
          duree_secondes = greatest(0, extract(epoch from instant - fixe.check_in)::int -
            (select coalesce(sum(extract(epoch from fin - debut)),0)::int from public.pauses where pointage_id = fixe.id))
          where id = fixe.id and statut = 'ouvert';
      when 'dejeuner_debut', 'pause_debut' then
        insert into public.pauses(pointage_id, type, debut)
          values (fixe.id, (case p_action when 'dejeuner_debut' then 'pause_dejeuner' else 'petite_pause' end)::public.type_pause, instant);
      when 'dejeuner_fin', 'pause_fin' then
        update public.pauses set fin = instant where id = pause_active.id and fin is null;
    end case;
    if not found then raise exception 'Le pointage a changé. Actualisez la fiche.'; end if;
    insert into public.pointages_delegues(collaborateur_id, auteur_id, action, horodatage)
      values (p_cible, acteur.id, p_action, instant);
    return public.pointer_pour_collaborateur(p_cible);
  end if;

  select coalesce(jsonb_agg(to_jsonb(h) order by h.horodatage desc, h.id desc),'[]'::jsonb) into historique
    from (select d.id,d.action,d.horodatage,u.nom as auteur from public.pointages_delegues d
          join public.utilisateurs u on u.id = d.auteur_id where d.collaborateur_id = p_cible
          order by d.horodatage desc,d.id desc limit 15) h;
  return jsonb_build_object('actions',actions,'historique',historique,
    'mode',case when session_active is not null or (flexible and fixe.id is null) then 'flexible' else 'fixe' end);
end;
$$;

revoke all on function public.pointer_pour_collaborateur(uuid,text) from public, anon;
grant execute on function public.pointer_pour_collaborateur(uuid,text) to authenticated;
