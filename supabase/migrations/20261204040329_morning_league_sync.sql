-- NULL for older ESPN connections: only a successful public sync may opt them in.
alter table public.user_leagues
  add column espn_requires_credentials boolean,
  add column needs_user_refresh boolean not null default false,
  add column scoring_period_id integer,
  add column scoring_settings jsonb;

grant select, update on public.user_leagues to service_role;
create index user_leagues_last_synced_idx on public.user_leagues (last_synced_at);
