-- Ideal Vent semi-rigid duct. DBTO 450/350/250/250 has a stock movement, so it is marked inactive instead of deleted.
-- Existing names, SKUs, stock, prices, and minimums are left as they are.

insert into public.materials (sku, name_zh, name_en, category_id, unit, location, min_stock, active, note, specs)
select 'ASRD1503', '', 'Semi Rigid Ducting 150mm x 3m', 'ab2568c3-f99b-434c-acba-238db299a5e0', 'length', '', 0, true, '', '{"diameter":"150mm","length":"3m"}'::jsonb
where not exists (select 1 from public.materials where sku = 'ASRD1503');

insert into public.materials (sku, name_zh, name_en, category_id, unit, location, min_stock, active, note, specs)
select 'ASRD2003', '', 'Semi Rigid Ducting 200mm x 3m', 'ab2568c3-f99b-434c-acba-238db299a5e0', 'length', '', 0, true, '', '{"diameter":"200mm","length":"3m"}'::jsonb
where not exists (select 1 from public.materials where sku = 'ASRD2003');

insert into public.supplier_products (material_id, supplier_id, supplier_code, supplier_product_name, price_ex_gst, currency, notes)
select m.id, '5aac3615-2c06-4358-b0bd-fce0831c4f73', m.sku, m.name_en, case m.sku when 'ASRD1503' then 18.90 else 28.00 end, 'AUD', ''
from public.materials m
where m.sku in ('ASRD1503', 'ASRD2003')
  and not exists (
    select 1 from public.supplier_products sp
    where sp.material_id = m.id and sp.supplier_id = '5aac3615-2c06-4358-b0bd-fce0831c4f73' and sp.supplier_code = m.sku
  );

update public.materials
set active = false
where sku = 'DBTO-450-350-250-250'
  and exists (select 1 from public.stock_movements where material_id = public.materials.id);
