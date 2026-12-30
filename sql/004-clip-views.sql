-- Run once in Supabase's SQL editor, after 003 and before the code that reads `clip_views` goes
-- live. It must return one row: rls true, open_grants 0, views_grants "INSERT, SELECT".

create table public.clip_views (
  footballer_id uuid not null,
  clip_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (footballer_id, clip_id),
  foreign key (footballer_id, clip_id) references public.clips (footballer_id, id) on delete cascade
);

alter table public.clip_views enable row level security;
revoke all on public.clip_views from anon, authenticated, service_role;
grant select, insert on public.clip_views to service_role;

select
  (select relrowsecurity from pg_class where oid = 'public.clip_views'::regclass) as rls,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'clip_views'
      and grantee in ('anon', 'authenticated')) as open_grants,
  (select string_agg(privilege_type, ', ' order by privilege_type)
    from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'clip_views'
      and grantee = 'service_role') as views_grants;
