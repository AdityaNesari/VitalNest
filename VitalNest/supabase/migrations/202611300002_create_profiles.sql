begin;

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  date_of_birth date check (date_of_birth between date '1900-01-01' and current_date),
  gender text not null default '' check (length(gender) <= 80),
  height_cm numeric check (height_cm > 0 and height_cm <= 1000),
  weight_kg numeric check (weight_kg > 0 and weight_kg <= 1000)
);

alter table public.profiles enable row level security;
alter table public.profiles force row level security;
revoke all on public.profiles from anon, authenticated;
grant select, insert, update, delete on public.profiles to authenticated;

create policy "Read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Insert own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Delete own profile" on public.profiles
  for delete to authenticated using ((select auth.uid()) = user_id);

commit;
