create table public.drill_video_invites (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz not null default (now() + interval '7 days'),
  claimed_at timestamptz
);
create table public.drill_videos (
  id uuid primary key,
  created_at timestamptz not null default now(),
  athlete_label text not null check (char_length(athlete_label) between 1 and 40),
  parent_email text not null check (char_length(parent_email) between 3 and 254),
  drill text not null check (char_length(drill) between 1 and 80),
  duration_seconds numeric(5,2) not null check (duration_seconds between 10 and 20),
  object_path text not null unique,
  coach_cue text check (char_length(coach_cue) <= 500)
);
alter table public.drill_video_invites enable row level security;
alter table public.drill_videos enable row level security;
revoke all on public.drill_video_invites, public.drill_videos from public, anon, authenticated;
grant insert (token_hash) on public.drill_video_invites to authenticated;
grant select, delete on public.drill_videos to authenticated;
grant update (coach_cue) on public.drill_videos to authenticated;
grant all on public.drill_video_invites, public.drill_videos to service_role;

create policy "Approved staff issue video invites" on public.drill_video_invites for insert to authenticated
  with check ((select public.roster_staff_authorized()));
create policy "Approved staff read video submissions" on public.drill_videos for select to authenticated
  using ((select public.roster_staff_authorized()));
create policy "Approved staff save coaching cues" on public.drill_videos for update to authenticated
  using ((select public.roster_staff_authorized())) with check ((select public.roster_staff_authorized()));
create policy "Approved staff remove video submissions" on public.drill_videos for delete to authenticated
  using ((select public.roster_staff_authorized()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rain-day-drill-videos','rain-day-drill-videos',false,18874368,array['video/mp4','video/quicktime']);
create policy "Approved staff read private drill objects" on storage.objects for select to authenticated
  using (bucket_id = 'rain-day-drill-videos' and (select public.roster_staff_authorized()));
create policy "Approved staff remove private drill objects" on storage.objects for delete to authenticated
  using (bucket_id = 'rain-day-drill-videos' and (select public.roster_staff_authorized()));
