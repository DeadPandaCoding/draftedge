alter table public.user_leagues add column is_active boolean not null default false;
update public.user_leagues l set is_active = true from (
  select distinct on (user_id) id from public.user_leagues
  order by user_id, last_synced_at desc, id
) chosen where l.id = chosen.id;
create unique index user_leagues_one_active on public.user_leagues(user_id) where is_active;

create function public.guard_league_slots() returns trigger language plpgsql
set search_path = '' as $$
declare slots integer;
begin
  if tg_op = 'UPDATE' then
    if new.user_id <> old.user_id or new.platform <> old.platform or new.platform_league_id <> old.platform_league_id then
      raise exception 'League connection identity cannot change';
    end if;
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(coalesce(new.user_id, old.user_id)::text, 73));
  if tg_op = 'DELETE' then return old; end if;
  if exists(select 1 from public.user_leagues where user_id=new.user_id and platform=new.platform and platform_league_id=new.platform_league_id) then
    return new;
  end if;
  select count(*) into slots from public.user_leagues where user_id=new.user_id;
  if slots >= 3 then raise exception using errcode='P0003', message='League slots full'; end if;
  new.is_active := slots = 0;
  return new;
end $$;
create trigger guard_league_slots before insert or delete or update of user_id,platform,platform_league_id
on public.user_leagues for each row execute function public.guard_league_slots();

create function public.restore_active_league() returns trigger language plpgsql set search_path='' as $$
begin
  if old.is_active then
    update public.user_leagues set is_active=true where id=(
      select id from public.user_leagues where user_id=old.user_id order by last_synced_at desc,id limit 1
    );
  end if;
  return null;
end $$;
create trigger restore_active_league after delete on public.user_leagues for each row execute function public.restore_active_league();

create function public.require_active_league() returns trigger language plpgsql set search_path='' as $$
begin
  if exists(select 1 from public.user_leagues where user_id=new.user_id)
     and not exists(select 1 from public.user_leagues where user_id=new.user_id and is_active) then
    raise exception 'Select an active league';
  end if;
  return null;
end $$;
create constraint trigger require_active_league after update of is_active on public.user_leagues
deferrable initially deferred for each row execute function public.require_active_league();

create function public.set_active_league(target uuid) returns void language plpgsql security invoker set search_path='' as $$
declare owner uuid := auth.uid();
begin
  perform pg_advisory_xact_lock(hashtextextended(owner::text,73));
  if not exists(select 1 from public.user_leagues where id=target and user_id=owner) then
    raise exception using errcode='P0002',message='Unknown league';
  end if;
  update public.user_leagues set is_active=false where user_id=owner and is_active and id<>target;
  update public.user_leagues set is_active=true where user_id=owner and id=target and not is_active;
end $$;
revoke all on function public.set_active_league(uuid) from public,anon;
grant execute on function public.set_active_league(uuid) to authenticated;
