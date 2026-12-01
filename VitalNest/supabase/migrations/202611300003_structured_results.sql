begin;

create or replace function public.valid_observations(items jsonb)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare item jsonb;
begin
  if jsonb_typeof(items) is distinct from 'array' then return false; end if;
  if jsonb_array_length(items) > 100 then return false; end if;
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item) is distinct from 'object' then return false; end if;
    if not (item ?& array['id', 'name', 'value', 'unit', 'referenceLow', 'referenceHigh']) then return false; end if;
    if item - array['id', 'name', 'value', 'unit', 'referenceLow', 'referenceHigh', 'method'] <> '{}'::jsonb then return false; end if;
    if jsonb_typeof(item->'id') <> 'string'
      or jsonb_typeof(item->'name') <> 'string'
      or jsonb_typeof(item->'unit') <> 'string'
      or jsonb_typeof(item->'value') <> 'number'
      or jsonb_typeof(item->'referenceLow') not in ('number', 'null')
      or jsonb_typeof(item->'referenceHigh') not in ('number', 'null')
      or (item ? 'method' and (jsonb_typeof(item->'method') <> 'string' or length(item->>'method') > 150))
      then return false; end if;
    if length(btrim(item->>'id')) not between 1 and 100
      or length(btrim(item->>'name')) not between 1 and 100
      or length(btrim(item->>'unit')) not between 1 and 40 then return false; end if;
    if item->>'referenceLow' is not null and item->>'referenceHigh' is not null
      and (item->>'referenceLow')::numeric > (item->>'referenceHigh')::numeric then return false; end if;
  end loop;
  return true;
end;
$$;

create function public.valid_qualitative_results(items jsonb)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare item jsonb;
begin
  if jsonb_typeof(items) is distinct from 'array' then return false; end if;
  if jsonb_array_length(items) > 100 then return false; end if;
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item) is distinct from 'object'
      or not (item ?& array['id', 'name', 'value', 'method'])
      or item - array['id', 'name', 'value', 'method'] <> '{}'::jsonb then return false; end if;
    if jsonb_typeof(item->'id') <> 'string' or jsonb_typeof(item->'name') <> 'string'
      or jsonb_typeof(item->'value') <> 'string' or jsonb_typeof(item->'method') <> 'string'
      then return false; end if;
    if length(btrim(item->>'id')) not between 1 and 100
      or length(btrim(item->>'name')) not between 1 and 100
      or length(btrim(item->>'value')) not between 1 and 200
      or length(item->>'method') > 150 then return false; end if;
  end loop;
  return true;
end;
$$;

revoke all on function public.valid_qualitative_results(jsonb) from public;
grant execute on function public.valid_qualitative_results(jsonb) to authenticated;

alter table public.reports
  add column specimen text not null default '' check (length(specimen) <= 150),
  add column qualitative_results jsonb not null default '[]'::jsonb check (public.valid_qualitative_results(qualitative_results)),
  add constraint reports_result_count check (jsonb_array_length(observations) + jsonb_array_length(qualitative_results) between 1 and 100);

commit;
