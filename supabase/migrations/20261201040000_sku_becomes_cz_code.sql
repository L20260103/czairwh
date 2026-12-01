-- Make the material SKU the Coolzone code. Old SKUs are kept in materials_sku_backup_20261201.
-- Existing supplier codes, names, prices, stock, and minimums are not changed.
-- A blank supplier code is filled from the old SKU only when the material has exactly one supplier
-- and that old SKU is not already stored as a supplier code.

create table if not exists public.materials_sku_backup_20261201 (
  id uuid primary key,
  sku text not null,
  cz_code text not null,
  backed_up_at timestamptz not null default now()
);

insert into public.materials_sku_backup_20261201 (id, sku, cz_code)
select m.id, m.sku, m.cz_code
from public.materials m
where not exists (
  select 1 from public.materials_sku_backup_20261201 b where b.id = m.id
);

alter table public.materials_sku_backup_20261201 enable row level security;
revoke all on public.materials_sku_backup_20261201 from anon, authenticated;

update public.supplier_products as offer
set supplier_code = material.sku
from public.materials as material
where offer.material_id = material.id
  and btrim(offer.supplier_code) = ''
  and (
    select count(distinct other.supplier_id)
    from public.supplier_products as other
    where other.material_id = material.id
  ) = 1
  and not exists (
    select 1
    from public.supplier_products as existing
    where existing.material_id = material.id
      and upper(btrim(existing.supplier_code)) = upper(btrim(material.sku))
  );

update public.materials
set sku = cz_code
where sku is distinct from cz_code;

create or replace function public.materials_set_cz_code()
returns trigger
language plpgsql
as $$
begin
  if new.cz_code is null or btrim(new.cz_code) = '' then
    new.cz_code := 'CZ' || lpad(nextval('public.materials_cz_code_seq')::text, 5, '0');
  end if;
  new.sku := new.cz_code;
  return new;
end;
$$;
