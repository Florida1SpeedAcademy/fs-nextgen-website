create table public.practice_attendance (
  id uuid primary key default gen_random_uuid(),
  practice_date date not null,
  athlete_name text not null check (
    athlete_name = btrim(athlete_name) and char_length(athlete_name) between 2 and 80
  ),
  practice_group text not null check (
    practice_group in ('Development', 'Sprints', 'Distance', 'Field Events', 'Conditioning')
  ),
  checked_in_at timestamptz not null default now()
);

create unique index practice_attendance_daily_athlete on public.practice_attendance
  (practice_date, lower(regexp_replace(athlete_name, '[[:space:]]+', ' ', 'g')));

alter table public.practice_attendance enable row level security;
revoke all on public.practice_attendance from public, anon, authenticated;
grant select, delete on public.practice_attendance to authenticated;
grant insert (practice_date, athlete_name, practice_group)
  on public.practice_attendance to authenticated;

create policy "Coaches can view practice attendance"
  on public.practice_attendance for select to authenticated
  using ((select public.drill_video_coach_authorized()));

create policy "Coaches can record practice attendance"
  on public.practice_attendance for insert to authenticated
  with check ((select public.drill_video_coach_authorized()));

create policy "Coaches can remove incorrect check-ins"
  on public.practice_attendance for delete to authenticated
  using ((select public.drill_video_coach_authorized()));
