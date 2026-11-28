-- DEV ONLY. Never apply to the existing production database.
begin;
create table public.navigator_admins (
 user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.navigator_admins enable row level security;
revoke all on public.navigator_admins from public, anon, authenticated;
grant select(user_id) on public.navigator_admins to authenticated;
create policy navigator_admin_read_self on public.navigator_admins for select to authenticated using (user_id=(select auth.uid()));
create table public.navigator_drafts (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 version integer not null default 1 check(version>0),
 updated_at timestamptz not null default now(),
 event jsonb not null check(octet_length(event::text)<=1048576 and coalesce(
 jsonb_typeof(event)='object' and event->'schemaVersion'='1'::jsonb and event->>'status'='draft' and event->>'timezone'='Asia/Tokyo' and
 jsonb_typeof(event->'title')='string' and jsonb_typeof(event->'slug')='string' and jsonb_typeof(event->'summary')='string' and
 jsonb_typeof(event->'sources')='array' and jsonb_typeof(event->'phases')='array' and jsonb_typeof(event->'teams')='array' and
 jsonb_typeof(event->'gifts')='array' and jsonb_typeof(event->'missions')='array' and jsonb_typeof(event->'pointRules')='array' and
 jsonb_typeof(event->'multipliers')='array' and jsonb_typeof(event->'rewards')='array' and jsonb_typeof(event->'presentation')='object',false))
);
create index navigator_drafts_owner_updated on public.navigator_drafts(owner_id,updated_at desc);
alter table public.navigator_drafts enable row level security;
revoke all on public.navigator_drafts from public,anon,authenticated;
grant select,delete on public.navigator_drafts to authenticated;
grant insert(event),update(event) on public.navigator_drafts to authenticated;
create policy navigator_drafts_owner_select on public.navigator_drafts for select to authenticated using (owner_id=(select auth.uid()) and exists(select 1 from public.navigator_admins a where a.user_id=(select auth.uid())));
create policy navigator_drafts_owner_insert on public.navigator_drafts for insert to authenticated with check (owner_id=(select auth.uid()) and exists(select 1 from public.navigator_admins a where a.user_id=(select auth.uid())));
create policy navigator_drafts_owner_update on public.navigator_drafts for update to authenticated using (owner_id=(select auth.uid()) and exists(select 1 from public.navigator_admins a where a.user_id=(select auth.uid()))) with check (owner_id=(select auth.uid()) and exists(select 1 from public.navigator_admins a where a.user_id=(select auth.uid())));
create policy navigator_drafts_owner_delete on public.navigator_drafts for delete to authenticated using (owner_id=(select auth.uid()) and exists(select 1 from public.navigator_admins a where a.user_id=(select auth.uid())));
create function public.navigator_draft_version() returns trigger language plpgsql security invoker set search_path='' as $$
begin new.version=old.version+1;new.updated_at=now();return new;end; $$;
revoke all on function public.navigator_draft_version() from public,anon,authenticated;
create trigger navigator_draft_version before update on public.navigator_drafts for each row execute function public.navigator_draft_version();
commit;
