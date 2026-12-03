begin;

-- Run as the application table owner (normally postgres in Supabase).
-- Repeat the default-grant statements for any additional migration role.
alter default privileges for role postgres in schema public revoke all on tables from public, anon, authenticated;

revoke all privileges on public.leagues, public.draft_states, public.starred_players,
  public.polls, public.poll_votes, public.user_leagues, public.projections_snapshots
  from public, anon, authenticated;
grant select, insert, update on public.leagues, public.draft_states, public.starred_players to authenticated;
grant select, insert, update, delete on public.user_leagues to authenticated;
grant select on public.polls to anon, authenticated;
grant insert on public.polls to authenticated;

-- Keep existing owner predicates. Restrict them to the signed-in API role.
alter table public.leagues enable row level security;
alter table public.draft_states enable row level security;
alter table public.starred_players enable row level security;
alter table public.user_leagues enable row level security;
alter table public.polls enable row level security;
alter table public.poll_votes enable row level security;
alter table public.projections_snapshots enable row level security;
alter policy "Users manage their own leagues" on public.leagues to authenticated;
alter policy "Users manage draft states for their leagues" on public.draft_states to authenticated;
alter policy "Users manage their own starred players" on public.starred_players to authenticated;
alter policy "Users manage their own synced leagues" on public.user_leagues to authenticated;
drop policy "Anyone can read votes" on public.poll_votes;
create policy "Users read their own ballot" on public.poll_votes for select to authenticated
  using (user_id = (select auth.uid()));
alter policy "Users cast their vote" on public.poll_votes to authenticated;
alter policy "Users change their vote" on public.poll_votes to authenticated;

-- Keep the privileged functions outside the Data API's exposed schemas.
-- Fixed SQL, an empty search path, and narrowly granted wrappers are intentional.
create schema draftedge_ballots;
revoke all on schema draftedge_ballots from public, anon, authenticated;
grant usage on schema draftedge_ballots to anon, authenticated;

create function draftedge_ballots.summary()
returns table(poll_id uuid, option integer, vote_count bigint, voted_by_me boolean)
language sql stable security definer set search_path = '' as $$
  select v.poll_id, v.option, count(*), coalesce(bool_or(v.user_id = (select auth.uid())), false)
  from public.poll_votes v group by v.poll_id, v.option;
$$;

create function draftedge_ballots.cast_vote(target_poll uuid, selected_option integer, expected_voter uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  voter uuid := auth.uid();
begin
  if voter is null or expected_voter is distinct from voter then
    raise exception 'Sign-in required' using errcode = '42501';
  end if;
  if selected_option is null or not exists (
    select 1 from public.polls p where p.id = target_poll
      and selected_option >= 0 and selected_option < jsonb_array_length(p.options)
  ) then
    raise exception 'Invalid poll option' using errcode = '22023';
  end if;
  insert into public.poll_votes (poll_id, user_id, option)
    values (target_poll, voter, selected_option)
    on conflict (poll_id, user_id) do update set option = excluded.option;
end;
$$;

create function public.poll_vote_summary()
returns table(poll_id uuid, option integer, vote_count bigint, voted_by_me boolean)
language sql stable security invoker set search_path = '' as $$
  select * from draftedge_ballots.summary();
$$;
create function public.cast_poll_vote(target_poll uuid, selected_option integer, expected_voter uuid)
returns void language sql security invoker set search_path = '' as $$
  select draftedge_ballots.cast_vote(target_poll, selected_option, expected_voter);
$$;

revoke all on function draftedge_ballots.summary(), draftedge_ballots.cast_vote(uuid, integer, uuid),
  public.poll_vote_summary(), public.cast_poll_vote(uuid, integer, uuid) from public, anon, authenticated;
grant execute on function public.poll_vote_summary(), draftedge_ballots.summary() to anon, authenticated;
grant execute on function public.cast_poll_vote(uuid, integer, uuid), draftedge_ballots.cast_vote(uuid, integer, uuid) to authenticated;

-- Verify in staging as metadata only: each query should return zero rows.
-- select relname from pg_class where relnamespace = 'public'::regnamespace
--   and relkind in ('r','p') and (not relrowsecurity or
--   has_table_privilege('anon', oid, 'TRUNCATE') or has_table_privilege('authenticated', oid, 'TRUNCATE'));
-- select r from (values ('anon'), ('authenticated')) roles(r)
--   where has_any_column_privilege(r::name, 'public.poll_votes', 'SELECT');
notify pgrst, 'reload schema';
commit;
