-- Adds 8 Vic Air Supply products (adjustable 4-way vents and square-to-round neck adaptors).
-- Each gets one materials row (stock 0, no movements, specs '{}') and one supplier_products row,
-- which is the single place supplier, supplier code and price live.
-- Also moves materials_cz_code_seq up to the highest CZ code in use, so app-created items
-- don't collide with CZ04427/CZ04428 (added with explicit codes on 8 Dec).
-- Does NOT change any existing material, offer, stock, movement or supplier row.
-- Idempotent: a product is skipped if Vic Air already has an offer with that supplier code.

with items(cz_code, name_en, category_en, supplier_code, supplier_product_name, price_ex_gst) as (
  values
    ('CZ04429', 'Adjustable 4-Way Vent Matte 230x230 Neck', 'Grilles & Diffusers', 'AVM9',    '230.230 Neck Adjustable 4-Way Vent Matte', 11.20),
    ('CZ04430', 'Adjustable 4-Way Vent Matte 300x300 Neck', 'Grilles & Diffusers', 'AVM12',   '300.300 Neck Adjustable 4-Way Vent Matte', 14.72),
    ('CZ04431', 'Neck Adaptor 230x230-150 Dia',             'Fittings',            'AV9A6',   '230.230 - 150 Dia. Adaptor', 3.36),
    ('CZ04432', 'Neck Adaptor 230x230-200 Dia',             'Fittings',            'AV9A8',   '230.230 - 200 Dia. Adaptor', 3.36),
    ('CZ04433', 'Neck Adaptor 230x230-250 Dia',             'Fittings',            'AV9A10',  '230.230 - 250 Dia. Adaptor', 3.36),
    ('CZ04434', 'Neck Adaptor 300x300-200 Dia',             'Fittings',            'AV12A8',  '300.300 - 200 Dia. Adaptor', 4.00),
    ('CZ04435', 'Neck Adaptor 300x300-250 Dia',             'Fittings',            'AV12A10', '300.300 - 250 Dia. Adaptor', 4.00),
    ('CZ04436', 'Neck Adaptor 300x300-300 Dia',             'Fittings',            'AV12A12', '300.300 - 300 Dia. Adaptor', 4.00)
),
vic as (select id from public.suppliers where name = 'Vic Air Supply'),
todo as (
  select i.* from items i
  where not exists (
    select 1 from public.supplier_products p, vic
    where p.supplier_id = vic.id and p.supplier_code = i.supplier_code
  )
  and not exists (select 1 from public.materials m where m.cz_code = i.cz_code)
),
new_materials as (
  insert into public.materials (cz_code, sku, name_en, name_zh, category_id, unit, location, min_stock, active, note, specs)
  select t.cz_code, t.cz_code, t.name_en, t.name_en, c.id, 'piece', '', 0, true, '', '{}'::jsonb
  from todo t
  join public.categories c on c.name_en = t.category_en and c.parent_id is null
  returning id, cz_code
)
insert into public.supplier_products (material_id, supplier_id, supplier_code, supplier_product_name, price_ex_gst, currency, notes, updated_at)
select nm.id, vic.id, t.supplier_code, t.supplier_product_name, t.price_ex_gst, 'AUD', '', now()
from new_materials nm
join todo t on t.cz_code = nm.cz_code
cross join vic
on conflict do nothing;

select setval('public.materials_cz_code_seq',
  greatest((select last_value from public.materials_cz_code_seq),
           (select max(substring(cz_code from 3)::int) from public.materials where cz_code ~ '^CZ[0-9]+$')),
  true);
