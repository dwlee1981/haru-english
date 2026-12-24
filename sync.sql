create table if not exists public.study_backups (
  owner uuid primary key default auth.uid() references auth.users on delete cascade,
  revision integer not null check (revision > 0),
  progress jsonb not null
);
alter table public.study_backups enable row level security;
revoke all on public.study_backups from anon, authenticated;
grant select, insert, update on public.study_backups to authenticated;
drop policy if exists own_study_backup on public.study_backups;
create policy own_study_backup on public.study_backups for all to authenticated
using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

