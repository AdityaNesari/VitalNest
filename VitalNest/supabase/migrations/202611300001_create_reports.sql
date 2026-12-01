-- Apply once through the Supabase SQL editor or `supabase db push`.
begin;

create function public.valid_observations(items jsonb)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  item jsonb;
begin
  if jsonb_typeof(items) is distinct from 'array' then return false; end if;
  if jsonb_array_length(items) < 1 or jsonb_array_length(items) > 100 then return false; end if;
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item) is distinct from 'object' then return false; end if;
    if not (item ?& array['id', 'name', 'value', 'unit', 'referenceLow', 'referenceHigh']) then return false; end if;
    if item - array['id', 'name', 'value', 'unit', 'referenceLow', 'referenceHigh'] <> '{}'::jsonb then return false; end if;
    if jsonb_typeof(item->'id') <> 'string'
      or jsonb_typeof(item->'name') <> 'string'
      or jsonb_typeof(item->'unit') <> 'string'
      or jsonb_typeof(item->'value') <> 'number'
      or jsonb_typeof(item->'referenceLow') not in ('number', 'null')
      or jsonb_typeof(item->'referenceHigh') not in ('number', 'null')
      then return false;
    end if;
    if length(btrim(item->>'id')) not between 1 and 100
      or length(btrim(item->>'name')) not between 1 and 100
      or length(btrim(item->>'unit')) not between 1 and 40
      then return false;
    end if;
    if item->>'referenceLow' is not null and item->>'referenceHigh' is not null
      and (item->>'referenceLow')::numeric > (item->>'referenceHigh')::numeric
      then return false;
    end if;
  end loop;
  return true;
end;
$$;

revoke all on function public.valid_observations(jsonb) from public;
grant execute on function public.valid_observations(jsonb) to authenticated;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (length(btrim(title)) between 1 and 150),
  test_date date not null check (test_date between date '1900-01-01' and date '9999-12-31'),
  laboratory text not null default '' check (length(laboratory) <= 150),
  category text not null check (category in ('Blood work', 'Thyroid', 'Diabetes', 'General', 'Other')),
  notes text not null default '' check (length(notes) <= 3000),
  observations jsonb not null check (public.valid_observations(observations)),
  created_at timestamptz not null default now()
);

create index reports_user_date_idx on public.reports(user_id, test_date desc, created_at desc);
alter table public.reports enable row level security;
alter table public.reports force row level security;

revoke all on public.reports from anon, authenticated;
grant select, insert, update, delete on public.reports to authenticated;

create policy "Read own reports" on public.reports
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Insert own reports" on public.reports
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own reports" on public.reports
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Delete own reports" on public.reports
  for delete to authenticated using ((select auth.uid()) = user_id);

commit;
