begin;
do $$
declare u uuid := gen_random_uuid(); target uuid;
begin
  insert into auth.users(id) values(u);
  perform set_config('request.jwt.claim.sub',u::text,true);
  insert into public.user_leagues(user_id,platform,platform_league_id,platform_user_id,league_name,scoring_format)
  values(u,'sleeper','1','1','A','PPR'),(u,'sleeper','2','1','B','Standard'),(u,'espn','3','1','C','PPR');
  assert (select is_active from public.user_leagues where user_id=u and platform_league_id='1');
  begin
    insert into public.user_leagues(user_id,platform,platform_league_id,platform_user_id,league_name,scoring_format)
    values(u,'espn','4','1','D','PPR');
    raise exception 'Fourth league was accepted';
  exception when sqlstate 'P0003' then null;
  end;
  select id into target from public.user_leagues where user_id=u and platform='espn';
  begin
    update public.user_leagues set is_active=true where id=target;
    raise exception 'Second active league was accepted';
  exception when unique_violation then null;
  end;
  perform public.set_active_league(target);
  assert (select is_active from public.user_leagues where id=target);
  delete from public.user_leagues where id=target;
  insert into public.user_leagues(user_id,platform,platform_league_id,platform_user_id,league_name,scoring_format)
  values(u,'espn','4','1','D','PPR');
  assert (select count(*)=3 and count(*) filter(where is_active)=1 from public.user_leagues where user_id=u);
end $$;
set constraints all immediate;
rollback;
