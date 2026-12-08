-- One insert into stock_movements updates stock, the supplier offer, the shelf cell, and the last operator.
-- Does not drop tables or columns, does not remove specs keys, and does not update existing
-- stock, names, SKUs, prices, movements, shelf rows, offers, or app_settings.
-- materials.needs_restock and restock_log are left alone.
-- job length and the return-recipient check are not changed.
-- stock_movements_fields_by_type is replaced NOT VALID with the same rules, plus Stocktake out
-- as well as 盘点出库 for a stock-count write-down. Existing rows are not scanned or rewritten.
-- New checks are NOT VALID.
-- placement_mode defaults to null. Null means do not change the shelf cell, so the previous app
-- can keep posting movements while this is live. The new app sends adjust, set, or none.
-- last_operator is still written. A second write from the previous app is the same value.

-- Confirmed empty before the index is created. Stops rather than merging or deleting rows.
do $$
begin
  if exists (
    select 1
    from public.supplier_products
    group by material_id, supplier_id, supplier_code
    having count(*) > 1
  ) then
    raise exception 'supplier_products has duplicate (material_id, supplier_id, supplier_code). No index was created and no rows were changed.';
  end if;
end $$;

create unique index if not exists supplier_products_material_supplier_code_idx
  on public.supplier_products (material_id, supplier_id, supplier_code);

alter table public.stock_movements
  add column if not exists supplier_code text,
  add column if not exists unit_price_ex_gst numeric(12, 2),
  add column if not exists placement_mode text,
  add column if not exists placement_qty numeric(12, 2),
  add column if not exists po_number text;

alter table public.stock_movements
  alter column placement_mode drop default;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stock_movements_placement_mode_known'
      and conrelid = 'public.stock_movements'::regclass
  ) then
    alter table public.stock_movements
      add constraint stock_movements_placement_mode_known
      check (placement_mode in ('adjust', 'set', 'none'))
      not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stock_movements_supplier_code_len'
      and conrelid = 'public.stock_movements'::regclass
  ) then
    alter table public.stock_movements
      add constraint stock_movements_supplier_code_len
      check (supplier_code is null or char_length(supplier_code) <= 80)
      not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stock_movements_unit_price_range'
      and conrelid = 'public.stock_movements'::regclass
  ) then
    alter table public.stock_movements
      add constraint stock_movements_unit_price_range
      check (unit_price_ex_gst is null or (unit_price_ex_gst >= 0 and unit_price_ex_gst <= 999999.99))
      not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stock_movements_placement_qty_range'
      and conrelid = 'public.stock_movements'::regclass
  ) then
    alter table public.stock_movements
      add constraint stock_movements_placement_qty_range
      check (placement_qty is null or (placement_qty >= 0 and placement_qty <= 99999.99))
      not valid;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'stock_movements_po_number_len'
      and conrelid = 'public.stock_movements'::regclass
  ) then
    alter table public.stock_movements
      add constraint stock_movements_po_number_len
      check (po_number is null or char_length(po_number) <= 80)
      not valid;
  end if;
end $$;

-- Same rules as the live check, and a stock-count write-down may say Stocktake out or 盘点出库.
-- NOT VALID skips the rows already stored. Replacing the check does not update those rows.
do $$
declare
  v_def text;
begin
  select pg_get_constraintdef(oid)
  into v_def
  from pg_constraint
  where conname = 'stock_movements_fields_by_type'
    and conrelid = 'public.stock_movements'::regclass;

  if v_def is null or position('Stocktake out' in v_def) = 0 then
    alter table public.stock_movements drop constraint if exists stock_movements_fields_by_type;
    alter table public.stock_movements
      add constraint stock_movements_fields_by_type
      check (
        (
          type = 'receipt'
          and job_number = ''
          and recipient = ''
        )
        or (
          type = 'issue'
          and reference in ('盘点出库', 'Stocktake out')
          and job_number = ''
          and recipient = ''
        )
        or (
          type = 'issue'
          and char_length(btrim(job_number)) > 0
          and char_length(btrim(recipient)) > 0
        )
        or (
          type = 'return'
          and char_length(btrim(job_number)) > 0
        )
      )
      not valid;
  end if;
end $$;

comment on constraint stock_movements_fields_by_type on public.stock_movements is
  'A receipt has no job or recipient. An issue needs a job and a recipient, unless it is a stock-count write-down (盘点出库 or Stocktake out) with both empty. A return needs a job. NOT VALID so existing rows stay as stored.';

comment on column public.stock_movements.supplier_code is
  'Supplier code typed on a receipt. Null when none was entered. Older rows stay null. Not stored on materials.specs.';
comment on column public.stock_movements.unit_price_ex_gst is
  'Unit price ex GST typed on a receipt. Null when none was entered. Offer prices stay on supplier_products.';
comment on column public.stock_movements.placement_mode is
  'Null and none leave the shelf cell alone. adjust changes it by the movement quantity. set writes placement_qty onto the cell. The column has no default, so an insert that omits it does not move the cell.';
comment on column public.stock_movements.placement_qty is
  'Absolute shelf quantity for placement_mode set, including 0. The movement quantity stays the stock delta. Null on older rows.';
comment on column public.stock_movements.po_number is
  'Optional PO number on a movement. Null on older rows. Return PO text already stored in reference is not copied here.';

create or replace function public.stock_movement_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before numeric(12, 2);
  v_after numeric(12, 2);
  v_before_text text;
  v_qty_text text;
begin
  if tg_op is distinct from 'INSERT' then
    raise exception 'CZ_STOCK_SHORT: This function only runs when a stock movement is inserted.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(new.material_id::text, 0));

  if new.supplier_code is not null then
    new.supplier_code := nullif(btrim(new.supplier_code), '');
  end if;
  if new.po_number is not null then
    new.po_number := nullif(btrim(new.po_number), '');
  end if;

  select movement.after_qty
  into v_before
  from public.stock_movements as movement
  where movement.material_id = new.material_id
  order by movement.at desc, movement.id desc
  limit 1;

  v_before := coalesce(v_before, 0);

  if new.type = 'issue' then
    v_after := v_before - new.quantity;
  else
    v_after := v_before + new.quantity;
  end if;

  if new.type = 'issue' and v_after < 0 then
    v_before_text := trim(trailing '.' from trim(trailing '0' from round(v_before, 2)::text));
    v_qty_text := trim(trailing '.' from trim(trailing '0' from round(new.quantity, 2)::text));
    raise exception 'CZ_STOCK_SHORT: Not enough stock. On hand is %. Cannot issue %.', v_before_text, v_qty_text;
  end if;

  new.before_qty := v_before;
  new.after_qty := v_after;
  return new;
end;
$$;

create or replace function public.stock_movement_after_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_name text;
  v_name_en text;
  v_name_zh text;
  v_sku text;
  v_price numeric(12, 2);
  v_id uuid;
  v_qty numeric;
  v_next numeric;
  v_qty_text text;
  v_found boolean;
begin
  if tg_op is distinct from 'INSERT' then
    raise exception 'CZ_OFFER: This function only runs when a stock movement is inserted.';
  end if;

  if new.type = 'receipt' and new.supplier_id is not null then
    v_code := nullif(btrim(coalesce(new.supplier_code, '')), '');
    v_price := new.unit_price_ex_gst;

    select btrim(material.name_en), btrim(material.name_zh), btrim(material.sku)
    into v_name_en, v_name_zh, v_sku
    from public.materials as material
    where material.id = new.material_id;

    v_name := left(coalesce(nullif(v_name_en, ''), nullif(v_name_zh, ''), nullif(v_sku, ''), 'Material'), 120);

    if v_code is null then
      if not exists (
        select 1
        from public.supplier_products as offer
        where offer.material_id = new.material_id
          and offer.supplier_id = new.supplier_id
      ) then
        begin
          insert into public.supplier_products (
            material_id, supplier_id, supplier_code, supplier_product_name, price_ex_gst, currency, notes, updated_at
          ) values (
            new.material_id,
            new.supplier_id,
            '',
            v_name,
            coalesce(v_price, 0),
            'AUD',
            '',
            now()
          );
        exception
          when unique_violation then
            insert into public.supplier_products (
              material_id, supplier_id, supplier_code, supplier_product_name, price_ex_gst, currency, notes, updated_at
            ) values (
              new.material_id,
              new.supplier_id,
              '',
              left(v_name || ' · ' || coalesce(nullif(v_sku, ''), new.material_id::text), 120),
              coalesce(v_price, 0),
              'AUD',
              '',
              now()
            );
        end;
      end if;
    else
      begin
        insert into public.supplier_products (
          material_id, supplier_id, supplier_code, supplier_product_name, price_ex_gst, currency, notes, updated_at
        ) values (
          new.material_id,
          new.supplier_id,
          v_code,
          v_name,
          coalesce(v_price, 0),
          'AUD',
          '',
          now()
        )
        on conflict (material_id, supplier_id, supplier_code)
        do update set
          price_ex_gst = case
            when v_price is null then public.supplier_products.price_ex_gst
            else v_price
          end,
          updated_at = now();
      exception
        when unique_violation then
          insert into public.supplier_products (
            material_id, supplier_id, supplier_code, supplier_product_name, price_ex_gst, currency, notes, updated_at
          ) values (
            new.material_id,
            new.supplier_id,
            v_code,
            left(v_name || ' · ' || coalesce(nullif(v_sku, ''), new.material_id::text), 120),
            coalesce(v_price, 0),
            'AUD',
            '',
            now()
          )
          on conflict (material_id, supplier_id, supplier_code)
          do update set
            price_ex_gst = case
              when v_price is null then public.supplier_products.price_ex_gst
              else v_price
            end,
            updated_at = now();
      end;
    end if;
  end if;

  if new.location_code is not null
    and btrim(new.location_code) <> ''
    and new.placement_mode in ('adjust', 'set')
  then
    select placement.id, placement.quantity
    into v_id, v_qty
    from public.material_locations as placement
    where placement.material_id = new.material_id
      and placement.location_code = new.location_code
    for update;

    v_found := found;
    if not v_found then
      v_qty := 0;
    end if;

    if new.placement_mode = 'set' then
      v_next := coalesce(new.placement_qty, new.quantity);
    elsif new.type = 'issue' then
      v_next := v_qty - new.quantity;
    else
      v_next := v_qty + new.quantity;
    end if;

    v_next := round(v_next, 2);

    if v_next < 0 then
      if not v_found then
        raise exception 'CZ_CELL_SHORT: This cell does not have that material.';
      end if;
      v_qty_text := trim(trailing '.' from trim(trailing '0' from round(v_qty, 2)::text));
      raise exception 'CZ_CELL_SHORT: This cell only has %. That is too much to issue.', v_qty_text;
    elsif v_next = 0 then
      if v_found then
        delete from public.material_locations where id = v_id;
      end if;
    elsif not v_found then
      insert into public.material_locations (material_id, location_code, quantity, notes)
      values (new.material_id, new.location_code, v_next, null);
    else
      update public.material_locations
      set quantity = v_next
      where id = v_id;
    end if;
  end if;

  insert into public.app_settings (setting_key, setting_value, updated_at)
  values ('last_operator', new.operator, now())
  on conflict (setting_key)
  do update set
    setting_value = excluded.setting_value,
    updated_at = excluded.updated_at;

  return null;
end;
$$;

comment on function public.stock_movement_before_insert() is
  'Sets before_qty and after_qty from the latest movement for this material. An issue that would go negative is rejected. Values sent by the client are replaced.';
comment on function public.stock_movement_after_insert() is
  'In the same transaction, updates the supplier offer, the shelf cell, and app_settings.last_operator. Does not write materials.specs, needs_restock, or restock_log.';

revoke all on function public.stock_movement_before_insert() from public;
revoke all on function public.stock_movement_after_insert() from public;
grant execute on function public.stock_movement_before_insert() to anon, authenticated;
grant execute on function public.stock_movement_after_insert() to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.stock_movement_before_insert() to service_role;
    grant execute on function public.stock_movement_after_insert() to service_role;
  end if;
end $$;

drop trigger if exists stock_movements_before_insert on public.stock_movements;
create trigger stock_movements_before_insert
  before insert on public.stock_movements
  for each row
  execute function public.stock_movement_before_insert();

drop trigger if exists stock_movements_after_insert on public.stock_movements;
create trigger stock_movements_after_insert
  after insert on public.stock_movements
  for each row
  execute function public.stock_movement_after_insert();
