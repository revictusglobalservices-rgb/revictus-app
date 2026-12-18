create or replace function revictus_private.synchroniser_adresse_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  profil public.utilisateurs%rowtype;
begin
  if new.email is not distinct from old.email then
    return new;
  end if;

  select * into profil from public.utilisateurs where id = old.id for update;
  if not found or profil.statut <> 'invite' then
    return new;
  end if;

  if profil.deleted_at is not null or profil.role not in ('collaborateur', 'manager')
     or old.last_sign_in_at is not null or old.email_confirmed_at is not null
     or new.email is null or lower(profil.email) is distinct from lower(old.email) then
    raise exception 'Ce compte doit être vérifié avant la correction de son invitation.';
  end if;

  update public.utilisateurs set email = new.email where id = old.id;
  delete from auth.one_time_tokens
    where user_id = old.id and token_type in ('confirmation_token', 'recovery_token');
  new.confirmation_token := '';
  new.confirmation_sent_at := null;
  new.recovery_token := '';
  new.recovery_sent_at := null;
  return new;
end;
$$;

revoke all on function revictus_private.synchroniser_adresse_invitation() from public;
create trigger revictus_synchroniser_adresse_invitation
before update of email on auth.users
for each row execute function revictus_private.synchroniser_adresse_invitation();
