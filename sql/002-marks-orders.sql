-- Run once in Supabase's SQL editor, after 001. It must return one row: rls true, open_grants 0,
-- orders_grants "INSERT, SELECT".

alter table public.clips add constraint clips_footballer_id unique (footballer_id, id);

create table public.clip_marks (
  footballer_id uuid not null,
  clip_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (footballer_id, clip_id),
  foreign key (footballer_id, clip_id) references public.clips (footballer_id, id) on delete cascade
);

create table public.orders (
  id uuid primary key,
  footballer_id uuid not null references auth.users (id),
  clip_ids uuid[] not null check (cardinality(clip_ids) > 0),
  notes text not null default '',
  created_at timestamptz not null default now()
);

alter table public.clip_marks enable row level security;
alter table public.orders enable row level security;
revoke all on public.clip_marks, public.orders from anon, authenticated, service_role;
grant select, insert, delete on public.clip_marks to service_role;
grant select, insert on public.orders to service_role;

select
  (select bool_and(relrowsecurity) from pg_class
    where oid in ('public.clip_marks'::regclass, 'public.orders'::regclass)) as rls,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and table_name in ('clip_marks', 'orders')
      and grantee in ('anon', 'authenticated')) as open_grants,
  (select string_agg(privilege_type, ', ' order by privilege_type)
    from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'orders'
      and grantee = 'service_role') as orders_grants;
