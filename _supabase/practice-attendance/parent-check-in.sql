create table fsa_private.practice_check_in_limits (
  source_hash text not null,
  starts_at timestamptz not null,
  attempts integer not null default 1,
  primary key (source_hash, starts_at)
);

create index practice_check_in_limits_expiry
  on fsa_private.practice_check_in_limits (starts_at);

alter table fsa_private.practice_check_in_limits enable row level security;
grant usage on schema fsa_private to service_role;
grant select, insert, update, delete on fsa_private.practice_check_in_limits to service_role;

alter table public.practice_attendance drop constraint practice_attendance_practice_group_check;
alter table public.practice_attendance add constraint practice_attendance_practice_group_check
  check (practice_group in ('Development', 'Sprints', 'Distance', 'Field Events', 'Conditioning', 'Not sure'));

grant insert on public.practice_attendance to service_role;

create function public.parent_practice_check_in(p_athlete text, p_group text, p_source_hash text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  window_start timestamptz := date_bin('10 minutes', now(), '2000-01-01 UTC'::timestamptz);
  attempt_count integer;
begin
  if p_source_hash is not null then
    delete from fsa_private.practice_check_in_limits where starts_at < window_start - interval '1 hour';
    insert into fsa_private.practice_check_in_limits as limits (source_hash, starts_at)
    values (p_source_hash, window_start)
    on conflict (source_hash, starts_at) do update set attempts = limits.attempts + 1
    where limits.attempts < 20
    returning attempts into attempt_count;
    if attempt_count is null then return false; end if;
  end if;

  insert into public.practice_attendance (practice_date, athlete_name, practice_group)
  values (timezone('America/New_York', now())::date, p_athlete, p_group)
  on conflict do nothing;
  return true;
end;
$$;

revoke all on function public.parent_practice_check_in(text, text, text) from public, anon, authenticated;
grant execute on function public.parent_practice_check_in(text, text, text) to service_role;
