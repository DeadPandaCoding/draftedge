begin;
create schema draftedge_limits;
revoke all on schema draftedge_limits from public, anon, authenticated;
grant usage on schema draftedge_limits to service_role;
create table draftedge_limits.sync_windows (
  bucket text primary key, window_start timestamptz not null, hits integer not null
);
alter table draftedge_limits.sync_windows enable row level security;
revoke all on draftedge_limits.sync_windows from public, anon, authenticated;
grant select, insert, update, delete on draftedge_limits.sync_windows to service_role;
create index sync_window_expiry on draftedge_limits.sync_windows(window_start);

-- Transactional upserts serialize concurrent callers. Raising rolls back BOTH counters.
create function public.consume_sync_quota(principal text, ip_hash text, kind text)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  started timestamptz := date_trunc('hour', statement_timestamp());
  counter text;
  ceiling integer;
  hits_after integer;
begin
  if kind not in ('league','refresh') or kind is null or principal is null or ip_hash is null then
    raise exception 'Invalid quota scope';
  end if;
  delete from draftedge_limits.sync_windows where window_start < started - interval '24 hours';
  foreach counter in array array[kind || ':ip:' || ip_hash, kind || ':user:' || principal] loop
    ceiling := case when counter = kind || ':ip:' || ip_hash then 60 when kind = 'refresh' then 2 else 12 end;
    insert into draftedge_limits.sync_windows as w values (counter, started, 1)
    on conflict (bucket) do update set hits = case when w.window_start = started then w.hits + 1 else 1 end,
      window_start = started returning hits into hits_after;
    if hits_after > ceiling then raise exception 'Quota reached' using errcode = 'DQ429'; end if;
  end loop;
end;
$$;
revoke all on function public.consume_sync_quota(text,text,text) from public, anon, authenticated;
grant execute on function public.consume_sync_quota(text,text,text) to service_role;
notify pgrst, 'reload schema';
commit;
