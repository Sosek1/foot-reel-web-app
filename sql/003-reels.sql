-- Run once in Supabase's SQL editor, after 002 and before the code that reads `reels` goes live. It
-- must return one row: rls true, open_grants 0, reels_grants "DELETE, INSERT, SELECT".

alter table public.orders add constraint orders_footballer_id unique (footballer_id, id);

create table public.reels (
  id uuid primary key,
  footballer_id uuid not null,
  order_id uuid not null,
  original_name text not null,
  size_bytes bigint not null,
  created_at timestamptz not null default now(),
  foreign key (footballer_id, order_id) references public.orders (footballer_id, id)
);
create index reels_order on public.reels (footballer_id, order_id, created_at desc);

alter table public.reels enable row level security;
revoke all on public.reels from anon, authenticated, service_role;
grant select, insert, delete on public.reels to service_role;

select
  (select relrowsecurity from pg_class where oid = 'public.reels'::regclass) as rls,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'reels'
      and grantee in ('anon', 'authenticated')) as open_grants,
  (select string_agg(privilege_type, ', ' order by privilege_type)
    from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'reels'
      and grantee = 'service_role') as reels_grants;
