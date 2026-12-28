create table public.clips (
  id uuid primary key,
  footballer_id uuid not null references auth.users (id),
  original_name text not null,
  size_bytes bigint not null,
  sha256 text not null,
  batch_id uuid not null,
  created_at timestamptz not null default now(),
  constraint clips_footballer_sha256 unique (footballer_id, sha256)
);
alter table public.clips enable row level security;
revoke all on public.clips from anon, authenticated;
grant select, insert, delete on public.clips to service_role;

select
  (select relrowsecurity from pg_class where oid = 'public.clips'::regclass) as rls,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'clips'
      and grantee in ('anon', 'authenticated')) as open_grants;
