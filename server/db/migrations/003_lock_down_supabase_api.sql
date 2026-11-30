-- Supabase publishes every table in the public schema through its REST API (PostgREST), reachable with the project's
-- anon/publishable key. This portal never uses that API: the server connects directly and enforces every permission itself.
-- Turning on row-level security with NO policies makes all portal tables unreadable and unwritable through that API,
-- while the server's own connection (the table owner) is unaffected. Harmless on plain PostgreSQL.
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = current_schema() loop
    execute format('alter table %I enable row level security', t.tablename);
  end loop;
  -- Also remove the API roles' direct grants where those roles exist (Supabase only).
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute format('revoke all on all tables in schema %I from anon', current_schema());
    execute format('revoke all on all sequences in schema %I from anon', current_schema());
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute format('revoke all on all tables in schema %I from authenticated', current_schema());
    execute format('revoke all on all sequences in schema %I from authenticated', current_schema());
  end if;
end $$;
