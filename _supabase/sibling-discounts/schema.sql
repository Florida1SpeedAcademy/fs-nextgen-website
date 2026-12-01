alter table public.roster_registrations
  add column sibling_discount_requested boolean not null default false;

alter table public.roster_dues
  add column sibling_discount_cents integer not null default 0,
  add constraint roster_dues_sibling_discount_check check (
    sibling_discount_cents between 0 and 22500
    and (plan = 'outdoor' or sibling_discount_cents = 0)
  );

alter table public.roster_due_audit
  add column previous_sibling_discount_cents integer,
  add column new_sibling_discount_cents integer;

create or replace function public.log_roster_due_changes()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  insert into public.roster_due_audit(
    registration_id, previous_plan, new_plan, changed_by,
    previous_sibling_discount_cents, new_sibling_discount_cents
  )
  values (
    new.registration_id, case when tg_op = 'UPDATE' then old.plan end, new.plan, auth.uid(),
    case when tg_op = 'UPDATE' then old.sibling_discount_cents end, new.sibling_discount_cents
  );
  return new;
end;
$function$;

drop trigger trg_roster_due_audit on public.roster_dues;
create trigger trg_roster_due_audit
after insert or update of plan, sibling_discount_cents on public.roster_dues
for each row execute function public.log_roster_due_changes();

create or replace function public.register_roster_candidate(p_key uuid, p_payload jsonb, p_ip_hash text)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare existing uuid; result uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_ip_hash,0));
  select id into existing from public.roster_registrations where submission_key = p_key;
  if existing is not null then return existing; end if;

  if (select count(*) from public.roster_rate_limits
      where ip_hash = p_ip_hash and created_at > now() - interval '10 minutes') >= 10
  then raise exception 'rate_limit'; end if;

  if p_payload->>'program' is distinct from 'Track & Field — $225 registration'
    or p_payload->>'season' is distinct from '2027'
    or (p_payload->>'consent')::boolean is distinct from true
  then raise exception 'invalid_registration'; end if;

  insert into public.roster_registrations(
    submission_key, first_name, last_name, guardian_name, email, phone, program,
    season, guardian_consent, sibling_discount_requested
  )
  values (
    p_key, p_payload->>'first_name', p_payload->>'last_name', p_payload->>'guardian_name',
    p_payload->>'email', p_payload->>'phone', p_payload->>'program', '2027', true,
    coalesce(p_payload->'sibling_discount_requested' = 'true'::jsonb, false)
  )
  on conflict(submission_key) do nothing returning id into result;
  if result is null then
    select id into result from public.roster_registrations where submission_key = p_key;
  end if;
  insert into public.roster_rate_limits(ip_hash) values(p_ip_hash);
  return result;
end;
$function$;
