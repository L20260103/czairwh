-- Coolzone barcode. Existing SKUs and supplier codes are not changed.

create sequence if not exists public.materials_cz_code_seq;

alter table public.materials add column if not exists cz_code text;

with numbered as (
  select id, row_number() over (order by created_at, sku) as n
  from public.materials
  where cz_code is null or btrim(cz_code) = ''
)
update public.materials as material
set cz_code = 'CZ' || lpad(numbered.n::text, 5, '0')
from numbered
where material.id = numbered.id
  and (material.cz_code is null or btrim(material.cz_code) = '');

select setval(
  'public.materials_cz_code_seq',
  coalesce((select max(substring(cz_code from 3)::integer) from public.materials), 1)
);

alter table public.materials alter column cz_code set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'materials_cz_code_format'
  ) then
    alter table public.materials
      add constraint materials_cz_code_format check (cz_code ~ '^CZ[0-9]{5,}$');
  end if;
end $$;

create unique index if not exists materials_cz_code_key on public.materials (cz_code);

create or replace function public.materials_set_cz_code()
returns trigger
language plpgsql
as $$
begin
  if new.cz_code is null or btrim(new.cz_code) = '' then
    new.cz_code := 'CZ' || lpad(nextval('public.materials_cz_code_seq')::text, 5, '0');
  end if;
  return new;
end;
$$;

drop trigger if exists materials_set_cz_code on public.materials;
create trigger materials_set_cz_code
before insert on public.materials
for each row execute function public.materials_set_cz_code();

grant usage, select on sequence public.materials_cz_code_seq to anon, authenticated;
