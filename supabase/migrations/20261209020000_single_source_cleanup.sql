-- One place for each fact.
-- Copies every materials.specs value into materials_specs_backup_20261209, then removes
-- duplicate supplier, brand, and price-book keys with jsonb minus. Other spec keys stay.
-- specs stays a JSON object.
-- Drops materials.location. The column is empty; the shelf is material_locations.
-- Drops materials.needs_restock. The column is false on every row and restock_log is empty,
-- so there is nothing to copy. An open restock_log row (restocked_at is null) is the flag.
-- Drops materials_sku_backup_20261201 and po_receipts_slip_note_backup_20261207.
-- Does not change names, SKUs, CZ codes, stock, prices, supplier offers, map quantities,
-- movements, min_stock (including Pair Coil), common_items, or the service_part tables.
-- Does not add a reorder status on stock.
-- Idempotent. One transaction.
--
-- The previous site selects materials.location and materials.needs_restock, and writes both.
-- After this file is applied and before the new site is deployed, that select fails and the
-- catalogue does not load. A restock_log write from the previous site still lands; the
-- following update of materials.needs_restock fails. No restock state and no shelf text
-- are lost, because the flag is false, the log is empty, and location is empty.

begin;

create table if not exists public.materials_specs_backup_20261209 (
  id uuid primary key,
  specs jsonb not null
);

insert into public.materials_specs_backup_20261209 (id, specs)
select m.id, m.specs
from public.materials m
where not exists (
  select 1 from public.materials_specs_backup_20261209 b where b.id = m.id
);

alter table public.materials_specs_backup_20261209 enable row level security;
revoke all on table public.materials_specs_backup_20261209 from anon, authenticated;

comment on table public.materials_specs_backup_20261209 is
  'Copy of materials.specs taken before supplier, brand, and price-book keys were removed on 9 Dec 2026. Not exposed to the app.';

update public.materials as material
set specs = material.specs - stripped.keys
from (
  select m.id, array_agg(keys.key) as keys
  from public.materials as m
  cross join lateral jsonb_object_keys(
    case when jsonb_typeof(m.specs) = 'object' then m.specs else '{}'::jsonb end
  ) as keys(key)
  where jsonb_typeof(m.specs) = 'object'
    and (
      keys.key in (
        'supplier',
        'supplier_code',
        'price_ex_gst',
        'price_ex_gst_per_piece',
        'brand_supplier',
        'brand',
        'price_as_printed',
        'description_as_printed',
        'price_inc_gst_as_printed',
        'price_your'
      )
      or keys.key ~ '^price_.+_list$'
    )
  group by m.id
) as stripped
where material.id = stripped.id
  and jsonb_typeof(material.specs) = 'object';

alter table public.materials
  drop column if exists location,
  drop column if exists needs_restock;

drop table if exists public.materials_sku_backup_20261201;
drop table if exists public.po_receipts_slip_note_backup_20261207;

commit;
