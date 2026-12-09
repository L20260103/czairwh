-- Adds 27 Vic Air Supply insulated branch fittings: BTO (size specific and multi), DBTO (size specific and multi) and Y branch.
-- Creates 7 new categories under Fittings (names follow Vic Air's own shop structure):
--   Fittings > Branch Take Off Insulated (BTO) > Multi BTOs / Size Specific BTOs
--   Fittings > Double Branch Take Off Insulated (DBTO) > Multi DBTOs / Size Specific DBTOs
--   Fittings > Y Branch Insulated
-- Each product gets one materials row (stock 0, no movements, specs '{}') and one supplier_products row,
-- which is the single place supplier, supplier code and price live. The Vic Air group is stored only as the category.
-- Does NOT change, move, rename or delete any existing category, material, offer, stock, movement or supplier row.
-- Idempotent: a product is skipped if Vic Air already has an offer with that supplier code; categories are only added if missing.
-- Names marked "(Vic Air)" would otherwise be identical to an existing item from another supplier.

insert into public.categories (name_zh, name_en, parent_id, sort_order)
select v.name, v.name, p.id, v.sort_order
from (values
  ('Branch Take Off Insulated (BTO)', 'Fittings', 10),
  ('Double Branch Take Off Insulated (DBTO)', 'Fittings', 20),
  ('Y Branch Insulated', 'Fittings', 30)
) as v(name, parent, sort_order)
join public.categories p on p.name_en = v.parent and p.parent_id is null
where not exists (select 1 from public.categories c where c.name_en = v.name and c.parent_id = p.id);

insert into public.categories (name_zh, name_en, parent_id, sort_order)
select v.name, v.name, p.id, v.sort_order
from (values
  ('Multi BTOs', 'Branch Take Off Insulated (BTO)', 1),
  ('Size Specific BTOs', 'Branch Take Off Insulated (BTO)', 2),
  ('Multi DBTOs', 'Double Branch Take Off Insulated (DBTO)', 1),
  ('Size Specific DBTOs', 'Double Branch Take Off Insulated (DBTO)', 2)
) as v(name, parent, sort_order)
join public.categories p on p.name_en = v.parent
join public.categories gp on gp.id = p.parent_id and gp.name_en = 'Fittings'
where not exists (select 1 from public.categories c where c.name_en = v.name and c.parent_id = p.id);

with items(cz_code, name_en, category_en, supplier_code, supplier_product_name, price_ex_gst) as (
  values
    ('CZ04437', 'BTO Insulated 300.200.200', 'Size Specific BTOs', '1288+', '300.200.200 BTO Ins', 21.46),
    ('CZ04438', 'BTO Insulated 150.150.150', 'Size Specific BTOs', '666+', '150.150.150 BTO Ins', 13.93),
    ('CZ04439', 'BTO Insulated 200.150.150 (Vic Air)', 'Size Specific BTOs', '866+', '200.150.150 BTO Ins (B2+)', 13.14),
    ('CZ04440', 'Multi BTO Insulated 200.200.200/150', 'Multi BTOs', 'B3+', '200.200.200/150 BTO Ins', 17.82),
    ('CZ04441', 'Multi BTO Insulated 250.200/150.150', 'Multi BTOs', 'B4+', '250.200/150.150 BTO Ins', 17.82),
    ('CZ04442', 'BTO Insulated 250.200.200 (Vic Air)', 'Size Specific BTOs', '1088+', '250.200.200 BTO Ins', 17.82),
    ('CZ04443', 'Multi BTO Insulated 250.250.200/150', 'Multi BTOs', 'B6+', '250.250.200/150 BTO Ins', 23.76),
    ('CZ04444', 'Multi BTO Insulated 300.300/250.150', 'Multi BTOs', 'B7+', '300.300/250.150 BTO Ins', 23.04),
    ('CZ04445', 'BTO Insulated 300.250.200', 'Size Specific BTOs', '12108+', '300.250.200 BTO Ins', 23.04),
    ('CZ04446', 'Multi BTO Insulated 300.300/250.250/200', 'Multi BTOs', 'B8+', '300.300/250.250/200 BTO Ins', 23.04),
    ('CZ04447', 'BTO Insulated 350.350.150', 'Size Specific BTOs', '14146+', '350.350.150 BTO Ins', 30.60),
    ('CZ04448', 'Multi BTO Insulated 350.350/300.250/200', 'Multi BTOs', 'B9+', '350.350/300.250/200 BTO Ins', 29.16),
    ('CZ04449', 'Multi BTO Insulated 350.350/300.300/250', 'Multi BTOs', 'B10+', '350.350/300.300/250 BTO Ins', 30.42),
    ('CZ04450', 'Multi BTO Insulated 450/400.400/350/300.250/200', 'Multi BTOs', 'B11+', '450/400.400/350/300.250/200 BTO Ins', 43.38),
    ('CZ04451', 'Multi BTO Insulated 450/400.400/350/300.350/300', 'Multi BTOs', 'B12+', '450/400.400/350/300.350/300 BTO Ins', 43.38),
    ('CZ04452', 'Y Branch Insulated 250.200.200', 'Y Branch Insulated', '1088Y+', '250.200.200 Y Ins', 22.50),
    ('CZ04453', 'DBTO Insulated 200.150.150.150 (Vic Air)', 'Size Specific DBTOs', '8666+', '200.150.150.150 DBTO Ins', 16.02),
    ('CZ04454', 'Multi DBTO Insulated 250.200/150.150.150', 'Multi DBTOs', 'DB2+', '250.200/150.150.150 DBTO Ins', 21.06),
    ('CZ04455', 'DBTO Insulated 300.200.200.200', 'Size Specific DBTOs', 'DB3+', '300.200.200.200 DBTO Ins 12888', 25.38),
    ('CZ04456', 'Multi DBTO Insulated 300.300/250.200/150.200/150', 'Multi DBTOs', 'DB4+', '300.300/250.200/150.200/150 DBTO Ins', 27.90),
    ('CZ04457', 'Multi DBTO Insulated 300.300/250.250.250', 'Multi DBTOs', 'DB5+', '300.300/250.250.250 DBTO Ins', 35.46),
    ('CZ04458', 'DBTO Insulated 350.300.200.150', 'Size Specific DBTOs', '141286+', '350.300.200.150 DBTO Ins', 33.30),
    ('CZ04459', 'Multi DBTO Insulated 350.350/300/250.250/200.250/200', 'Multi DBTOs', 'DB6+', '350.350/300/250.250/200.250/200 DBTO Ins', 34.92),
    ('CZ04460', 'Multi DBTO Insulated 350.350/300.300/250.300/250', 'Multi DBTOs', 'DB7+', '350.350/300.300/250.300/250 DBTO Ins', 41.40),
    ('CZ04461', 'Multi DBTO Insulated 450/400.400/350/300.250/200.250/200', 'Multi DBTOs', 'DB9+', '450/400.400/350/300.250/200.250/200 Multi DBTO Ins', 46.44),
    ('CZ04462', 'Multi DBTO Insulated 450.400/400.350.300/350.300/350.300', 'Multi DBTOs', 'DB10+', '450.400/400.350.300/350.300/350.300 DBTO Ins', 49.32),
    ('CZ04463', 'Multi DBTO Insulated 400.400/350/300.300/250.300/250', 'Multi DBTOs', 'DB8+', '400.400/350/300.300/250.300/250 DBTO Ins', 44.46)
),
vic as (select id from public.suppliers where name = 'Vic Air Supply'),
cats as (
  select c.id, c.name_en from public.categories c
  join public.categories p on p.id = c.parent_id
  where (p.name_en in ('Branch Take Off Insulated (BTO)', 'Double Branch Take Off Insulated (DBTO)') and c.name_en in ('Multi BTOs','Size Specific BTOs','Multi DBTOs','Size Specific DBTOs'))
     or (p.name_en = 'Fittings' and c.name_en = 'Y Branch Insulated')
),
todo as (
  select i.* from items i
  where not exists (
    select 1 from public.supplier_products p, vic
    where p.supplier_id = vic.id and p.supplier_code = i.supplier_code
  )
  and not exists (select 1 from public.materials m where m.cz_code = i.cz_code)
),
new_materials as (
  insert into public.materials (cz_code, sku, name_en, name_zh, category_id, unit, min_stock, active, note, specs)
  select t.cz_code, t.cz_code, t.name_en, t.name_en, c.id, 'piece', 0, true, '', '{}'::jsonb
  from todo t
  join cats c on c.name_en = t.category_en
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
