-- Run once in Supabase's SQL editor, after 005 and before the code that reads `removed_at` goes
-- live. It must return one row: rls true, open_grants 0, clips_grants "DELETE, INSERT, SELECT",
-- clips_updates "removed_at".

begin;
alter table public.clips add column removed_at timestamptz;
revoke all on public.clips from anon, authenticated, service_role;
grant select, insert, delete, update (removed_at) on public.clips to service_role;
commit;

select
  (select relrowsecurity from pg_class where oid = 'public.clips'::regclass) as rls,
  (select count(*) from information_schema.role_column_grants
    where table_schema = 'public' and table_name = 'clips'
      and grantee in ('anon', 'authenticated')) as open_grants,
  (select string_agg(privilege_type, ', ' order by privilege_type)
    from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'clips'
      and grantee = 'service_role') as clips_grants,
  (select string_agg(column_name, ', ' order by column_name)
    from information_schema.role_column_grants
    where table_schema = 'public' and table_name = 'clips'
      and grantee = 'service_role' and privilege_type = 'UPDATE') as clips_updates;
