-- Run in a development Supabase SQL editor after applying the migration.
-- All fixtures are rolled back. Any failed assertion raises an exception.
begin;

insert into auth.users (id, email) values
  ('ef763ac0-51f7-4502-8970-e949aa8e0a01', 'vitalnest-rls-a@example.test'),
  ('ef763ac0-51f7-4502-8970-e949aa8e0a02', 'vitalnest-rls-b@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'ef763ac0-51f7-4502-8970-e949aa8e0a01', true);

insert into public.reports (id, title, test_date, category, observations) values (
  'ef763ac0-51f7-4502-8970-e949aa8e0a03', 'RLS test', '2026-01-01', 'General',
  '[{"id":"test","name":"Glucose","value":95,"unit":"mg/dL","referenceLow":70,"referenceHigh":99}]'
);
insert into public.profiles (date_of_birth, gender, height_cm, weight_kg)
values ('2000-01-01', 'Test', 170, 70);

insert into public.reports (id, title, test_date, category, specimen, observations, qualitative_results) values (
  'ef763ac0-51f7-4502-8970-e949aa8e0a04', 'Structured results test', '2026-01-01', 'General', 'Blood',
  '[]', '[{"id":"q","name":"Culture","value":"Negative","method":"PCR"}]'
);

do $$
begin
  if not exists (select 1 from public.reports where id = 'ef763ac0-51f7-4502-8970-e949aa8e0a03') then
    raise exception 'Owner cannot read own report';
  end if;
  if not exists (select 1 from public.profiles where user_id = 'ef763ac0-51f7-4502-8970-e949aa8e0a01') then
    raise exception 'Owner cannot read own profile';
  end if;
  if not exists (select 1 from public.reports where id = 'ef763ac0-51f7-4502-8970-e949aa8e0a04'
    and specimen = 'Blood' and qualitative_results->0->>'method' = 'PCR') then
    raise exception 'Structured result details were not saved';
  end if;
  begin
    insert into public.reports (title, test_date, category, observations, qualitative_results)
    values ('Invalid result', '2026-01-01', 'General', '[]',
      '[{"id":"q","name":"Culture","value":"","method":""}]');
    raise exception 'Empty qualitative result was allowed';
  exception when check_violation then null;
  end;
  begin
    insert into public.reports (title, test_date, category, observations, qualitative_results)
    values ('Missing results', '2026-01-01', 'General', '[]', '[]');
    raise exception 'Report without results was allowed';
  exception when check_violation then null;
  end;
  begin
    update public.profiles set user_id = 'ef763ac0-51f7-4502-8970-e949aa8e0a02'
      where user_id = 'ef763ac0-51f7-4502-8970-e949aa8e0a01';
    raise exception 'Owner was allowed to transfer profile ownership';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.profiles (user_id) values ('ef763ac0-51f7-4502-8970-e949aa8e0a02');
    raise exception 'Owner was allowed to insert another profile';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.reports set user_id = 'ef763ac0-51f7-4502-8970-e949aa8e0a02'
      where id = 'ef763ac0-51f7-4502-8970-e949aa8e0a03';
    raise exception 'Owner was allowed to transfer report ownership';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.reports (user_id, title, test_date, category, observations) values (
      'ef763ac0-51f7-4502-8970-e949aa8e0a02', 'Forged owner', '2026-01-01', 'General',
      '[{"id":"test","name":"Glucose","value":95,"unit":"mg/dL","referenceLow":null,"referenceHigh":null}]'
    );
    raise exception 'Owner was allowed to insert for another user';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', 'ef763ac0-51f7-4502-8970-e949aa8e0a02', true);
do $$
declare affected integer;
begin
  if exists (select 1 from public.reports where id = 'ef763ac0-51f7-4502-8970-e949aa8e0a03') then
    raise exception 'Non-owner can read private report';
  end if;
  if exists (select 1 from public.reports where id = 'ef763ac0-51f7-4502-8970-e949aa8e0a04') then
    raise exception 'Non-owner can read structured result report';
  end if;
  if exists (select 1 from public.profiles where user_id = 'ef763ac0-51f7-4502-8970-e949aa8e0a01') then
    raise exception 'Non-owner can read private profile';
  end if;
  update public.profiles set gender = 'Unauthorized change' where user_id = 'ef763ac0-51f7-4502-8970-e949aa8e0a01';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Non-owner can update private profile'; end if;
  delete from public.profiles where user_id = 'ef763ac0-51f7-4502-8970-e949aa8e0a01';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Non-owner can delete private profile'; end if;
  update public.reports set title = 'Unauthorized change' where id = 'ef763ac0-51f7-4502-8970-e949aa8e0a03';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Non-owner can update private report'; end if;
  delete from public.reports where id = 'ef763ac0-51f7-4502-8970-e949aa8e0a03';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Non-owner can delete private report'; end if;
end;
$$;

select set_config('request.jwt.claim.sub', 'ef763ac0-51f7-4502-8970-e949aa8e0a01', true);
delete from public.reports where id = 'ef763ac0-51f7-4502-8970-e949aa8e0a03';
do $$
begin
  if exists (select 1 from public.reports where id = 'ef763ac0-51f7-4502-8970-e949aa8e0a03') then
    raise exception 'Owner cannot delete own report';
  end if;
end;
$$;

rollback;
