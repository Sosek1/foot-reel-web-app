-- Run once in Supabase's SQL editor, after 004 and before the code that reads `clip_notes` goes
-- live. It must return one row: rls true, open_grants 0,
-- notes_grants "DELETE, INSERT, SELECT, UPDATE".

create table public.clip_notes (
  footballer_id uuid not null,
  clip_id uuid not null,
  note text not null check (note <> ''),
  updated_at timestamptz not null default now(),
  primary key (footballer_id, clip_id),
  foreign key (footballer_id, clip_id) references public.clips (footballer_id, id) on delete cascade
);

alter table public.clip_notes enable row level security;
revoke all on public.clip_notes from anon, authenticated, service_role;
grant select, insert, update, delete on public.clip_notes to service_role;

select
  (select relrowsecurity from pg_class where oid = 'public.clip_notes'::regclass) as rls,
  (select count(*) from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'clip_notes'
      and grantee in ('anon', 'authenticated')) as open_grants,
  (select string_agg(privilege_type, ', ' order by privilege_type)
    from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'clip_notes'
      and grantee = 'service_role') as notes_grants;
