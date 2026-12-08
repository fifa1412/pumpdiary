-- Exact row counts of the tables that move, one "schema.table|count" per line.
create temp table _counts (name text, n bigint);

do $$
declare
  t record;
  c bigint;
begin
  for t in
    select table_schema, table_name
    from information_schema.tables
    where table_type = 'BASE TABLE'
      and (table_schema = 'public'
           or (table_schema = 'auth' and table_name in ('users', 'identities'))
           or (table_schema = 'storage' and table_name in ('buckets', 'objects')))
  loop
    execute format('select count(*) from %I.%I', t.table_schema, t.table_name) into c;
    insert into _counts values (t.table_schema || '.' || t.table_name, c);
  end loop;
end
$$;

select name || '|' || n from _counts order by name;
