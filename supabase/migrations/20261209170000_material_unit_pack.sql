-- Adds 'pack' to the allowed material units. Changes no rows.
-- The unit check matches the constraint already applied in production.
-- Pack is a whole number, the same as box, so the minimum check and the
-- quantity correction label include it. No material, stock, price, or movement row is updated.

begin;

alter table public.materials drop constraint if exists materials_unit_known;

alter table public.materials
  add constraint materials_unit_known
  check (unit = any (array['piece','set','unit','roll','bottle','box','pair','pack','length','metre','kg','litre','sqm']))
  not valid;

alter table public.materials validate constraint materials_unit_known;

alter table public.materials drop constraint if exists materials_integer_min_stock;

alter table public.materials
  add constraint materials_integer_min_stock
  check (
    unit not in ('piece', 'set', 'unit', 'roll', 'bottle', 'box', 'pair', 'pack', 'length')
    or min_stock = trunc(min_stock)
  )
  not valid;

alter table public.materials validate constraint materials_integer_min_stock;

create or replace function public.correct_movement_quantity(
  movement_id uuid,
  quantity numeric,
  operator text,
  job_number text,
  recipient text,
  reference text,
  notes text
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_operator text := regexp_replace(btrim(coalesce(operator, '')), '\s+', ' ', 'g');
  v_job text := regexp_replace(btrim(coalesce(job_number, '')), '\s+', ' ', 'g');
  v_recipient text := regexp_replace(btrim(coalesce(recipient, '')), '\s+', ' ', 'g');
  v_reference text := regexp_replace(btrim(coalesce(reference, '')), '\s+', ' ', 'g');
  v_notes text := regexp_replace(btrim(coalesce(notes, '')), '\s+', ' ', 'g');
  v_row public.stock_movements%rowtype;
  v_material_id uuid;
  v_type text;
  v_old_qty numeric(12, 2);
  v_new_qty numeric(12, 2);
  v_at timestamptz;
  v_location text;
  v_mode text;
  v_placement_qty numeric(12, 2);
  v_unit text;
  v_unit_label text;
  v_integer boolean;
  v_stocktake_issue boolean;
  v_stock_delta numeric(12, 2);
  v_min_after numeric(12, 2);
  v_issued numeric(12, 2);
  v_returned_others numeric(12, 2);
  v_returnable numeric(12, 2);
  v_touch_cell boolean;
  v_cell_id uuid;
  v_cell_qty numeric;
  v_cell_found boolean;
  v_next numeric;
  v_new_place numeric(12, 2);
  v_line text;
  v_full text;
  v_local timestamp;
  v_qty_text text;
  v_old_text text;
  v_new_text text;
  v_date text;
begin
  select movement.material_id
  into v_material_id
  from public.stock_movements as movement
  where movement.id = movement_id;

  if v_material_id is null then
    raise exception 'CZ_QTY: That movement is no longer in the list.';
  end if;

  -- Same lock a new movement takes, so a post and a correction cannot pass each other.
  perform pg_advisory_xact_lock(hashtextextended(v_material_id::text, 0));

  select movement.*
  into v_row
  from public.stock_movements as movement
  where movement.id = movement_id
  for update;

  if not found then
    raise exception 'CZ_QTY: That movement is no longer in the list.';
  end if;

  v_type := v_row.type;
  v_old_qty := v_row.quantity;
  v_at := v_row.at;
  v_location := btrim(coalesce(v_row.location_code, ''));
  v_mode := v_row.placement_mode;
  v_placement_qty := v_row.placement_qty;

  if v_type not in ('receipt', 'issue', 'return') then
    raise exception 'CZ_QTY: This movement cannot be corrected.';
  end if;

  select material.unit
  into v_unit
  from public.materials as material
  where material.id = v_material_id;

  v_unit_label := case v_unit
    when 'piece' then 'piece'
    when 'set' then 'set'
    when 'unit' then 'unit'
    when 'roll' then 'roll'
    when 'bottle' then 'bottle'
    when 'box' then 'box'
    when 'pair' then 'pair'
    when 'pack' then 'pack'
    when 'length' then 'length'
    when 'metre' then 'metre'
    when 'kg' then 'kilogram'
    when 'litre' then 'litre'
    when 'sqm' then 'square metre'
    else 'unit'
  end;
  v_integer := v_unit in ('piece', 'set', 'unit', 'roll', 'bottle', 'box', 'pair', 'pack', 'length');

  if quantity is null then
    raise exception 'CZ_QTY: Enter a quantity.';
  end if;
  if quantity <> round(quantity, 2) then
    raise exception 'CZ_QTY: % allows at most 2 decimal places.', v_unit_label;
  end if;
  v_new_qty := round(quantity, 2);
  if v_integer and v_new_qty <> trunc(v_new_qty) then
    raise exception 'CZ_QTY: % only accepts whole numbers.', v_unit_label;
  end if;
  if v_new_qty <= 0 then
    raise exception 'CZ_QTY: Quantity must be greater than 0.';
  end if;
  if v_new_qty > 99999.99 then
    raise exception 'CZ_QTY: One entry cannot exceed 99999.99.';
  end if;

  v_stocktake_issue := v_type = 'issue' and v_reference in ('Stocktake out', '盘点出库');
  if v_type = 'receipt' or v_stocktake_issue then
    v_job := '';
    v_recipient := '';
  end if;

  if char_length(v_operator) < 1 then
    raise exception 'CZ_QTY: Enter an operator.';
  end if;
  if char_length(v_operator) > 40 then
    raise exception 'CZ_QTY: Operator must be 1 to 40 characters.';
  end if;
  if char_length(v_job) > 40 then
    raise exception 'CZ_QTY: Job cannot be longer than 40 characters.';
  end if;
  if char_length(v_recipient) > 40 then
    raise exception 'CZ_QTY: Recipient cannot be longer than 40 characters.';
  end if;
  if char_length(v_reference) > 80 then
    raise exception 'CZ_QTY: Reference cannot be longer than 80 characters.';
  end if;
  if v_type = 'issue' and not v_stocktake_issue and (char_length(v_job) = 0 or char_length(v_recipient) = 0) then
    raise exception 'CZ_QTY: An issue needs a job number and a recipient.';
  end if;
  if v_type = 'return' and char_length(v_job) = 0 then
    raise exception 'CZ_QTY: A return needs a job number.';
  end if;
  if v_type = 'return' and char_length(v_recipient) = 0 then
    raise exception 'CZ_QTY: Choose who returned it.';
  end if;

  if v_new_qty = v_old_qty then
    update public.stock_movements as movement
    set
      operator = v_operator,
      job_number = v_job,
      recipient = v_recipient,
      reference = v_reference,
      notes = v_notes
    where movement.id = movement_id
    returning * into v_row;
    return to_jsonb(v_row);
  end if;

  -- Receipt and return add the difference. An issue does the reverse.
  if v_type = 'issue' then
    v_stock_delta := v_old_qty - v_new_qty;
  else
    v_stock_delta := v_new_qty - v_old_qty;
  end if;

  select coalesce(min(movement.after_qty), 0)
  into v_min_after
  from public.stock_movements as movement
  where movement.material_id = v_material_id
    and (movement.at, movement.id) >= (v_at, movement_id);

  if v_min_after + v_stock_delta < 0 then
    if v_type = 'issue' then
      raise exception 'CZ_STOCK_SHORT: Not enough stock. On hand is % %. Cannot issue % %.',
        trim(trailing '.' from trim(trailing '0' from round(v_min_after + v_old_qty, 2)::text)),
        v_unit_label,
        trim(trailing '.' from trim(trailing '0' from v_new_qty::text)),
        v_unit_label;
    end if;
    raise exception 'CZ_STOCK_SHORT: Not enough stock. On hand is % %. Cannot reduce this % by % %.',
      trim(trailing '.' from trim(trailing '0' from round(v_min_after, 2)::text)),
      v_unit_label,
      v_type,
      trim(trailing '.' from trim(trailing '0' from round(-v_stock_delta, 2)::text)),
      v_unit_label;
  end if;

  if v_type = 'return' and v_job <> '' then
    select
      coalesce(sum(movement.quantity) filter (where movement.type = 'issue'), 0),
      coalesce(sum(movement.quantity) filter (where movement.type = 'return' and movement.id <> movement_id), 0)
    into v_issued, v_returned_others
    from public.stock_movements as movement
    where movement.material_id = v_material_id
      and lower(regexp_replace(btrim(movement.job_number), '\s+', ' ', 'g')) = lower(v_job);

    if v_issued > 0 and v_returned_others + v_new_qty > v_issued then
      v_returnable := greatest(v_issued - v_returned_others, 0);
      raise exception 'CZ_RETURN_SHORT: Return exceeds what this job took. % % can still be returned (issued %, returned %).',
        trim(trailing '.' from trim(trailing '0' from round(v_returnable, 2)::text)),
        v_unit_label,
        trim(trailing '.' from trim(trailing '0' from round(v_issued, 2)::text)),
        trim(trailing '.' from trim(trailing '0' from round(v_returned_others, 2)::text));
    end if;
  end if;

  -- adjust and set wrote the shelf when the movement was posted. none, and a blank location, did not.
  -- A receipt with no location lives only in the stock book. Correcting it changes that book, not a cell.
  v_touch_cell := v_location <> '' and v_mode in ('adjust', 'set');
  v_new_place := v_placement_qty;
  if v_mode = 'set' then
    v_new_place := round(coalesce(v_placement_qty, v_old_qty) + v_stock_delta, 2);
    if v_new_place < 0 then
      raise exception 'CZ_CELL_SHORT: This cell only has %. The correction would make it negative.',
        trim(trailing '.' from trim(trailing '0' from round(coalesce(v_placement_qty, v_old_qty), 2)::text));
    end if;
    if v_new_place > 99999.99 then
      raise exception 'CZ_QTY: One entry cannot exceed 99999.99.';
    end if;
  end if;

  if v_touch_cell then
    select placement.id, placement.quantity
    into v_cell_id, v_cell_qty
    from public.material_locations as placement
    where placement.material_id = v_material_id
      and placement.location_code = v_location
    for update;

    v_cell_found := found;
    if not v_cell_found then
      v_cell_qty := 0;
    end if;

    v_next := round(v_cell_qty + v_stock_delta, 2);
    if v_next < 0 then
      if not v_cell_found then
        raise exception 'CZ_CELL_SHORT: This cell does not have that material.';
      end if;
      v_qty_text := trim(trailing '.' from trim(trailing '0' from round(v_cell_qty, 2)::text));
      raise exception 'CZ_CELL_SHORT: This cell only has %. The correction would make it negative.', v_qty_text;
    elsif v_next = 0 then
      if v_cell_found then
        delete from public.material_locations where id = v_cell_id;
      end if;
    elsif not v_cell_found then
      begin
        insert into public.material_locations (material_id, location_code, quantity, notes)
        values (v_material_id, v_location, v_next, null);
      exception
        when foreign_key_violation then
          raise exception 'CZ_CELL_SHORT: That cell is not on the warehouse map.';
        when unique_violation then
          update public.material_locations
          set quantity = v_next
          where material_id = v_material_id
            and location_code = v_location;
      end;
    else
      update public.material_locations
      set quantity = v_next
      where id = v_cell_id;
    end if;
  end if;

  v_local := timezone('Australia/Melbourne', now());
  v_date := extract(day from v_local)::int::text || ' ' ||
    case extract(month from v_local)::int
      when 1 then 'Jan' when 2 then 'Feb' when 3 then 'Mar' when 4 then 'Apr'
      when 5 then 'May' when 6 then 'Jun' when 7 then 'Jul' when 8 then 'Aug'
      when 9 then 'Sep' when 10 then 'Oct' when 11 then 'Nov' else 'Dec'
    end || ' ' || extract(year from v_local)::int::text;
  v_old_text := trim(trailing '.' from trim(trailing '0' from v_old_qty::text));
  v_new_text := trim(trailing '.' from trim(trailing '0' from v_new_qty::text));
  v_line := 'Qty corrected ' || v_old_text || ' -> ' || v_new_text || ' on ' || v_date || ' by ' || v_operator;
  if v_notes = '' then
    v_full := v_line;
  else
    v_full := v_notes || E'\n' || v_line;
  end if;
  if char_length(v_full) > 200 then
    raise exception 'CZ_NOTES: Notes cannot be longer than 200 characters.';
  end if;

  update public.stock_movements as movement
  set
    quantity = v_new_qty,
    after_qty = round(movement.before_qty + case when v_type = 'issue' then -v_new_qty else v_new_qty end, 2),
    placement_qty = case when v_mode = 'set' then v_new_place else movement.placement_qty end,
    operator = v_operator,
    job_number = v_job,
    recipient = v_recipient,
    reference = v_reference,
    notes = v_full
  where movement.id = movement_id
  returning * into v_row;

  -- Later rows keep their quantity, type, job, location, notes, and price.
  -- Their stored before and after shift by the same difference so the next post still reads one balance.
  update public.stock_movements as movement
  set
    before_qty = round(movement.before_qty + v_stock_delta, 2),
    after_qty = round(movement.after_qty + v_stock_delta, 2)
  where movement.material_id = v_material_id
    and (movement.at, movement.id) > (v_at, movement_id);

  return to_jsonb(v_row);
end;
$$;

comment on function public.correct_movement_quantity(uuid, numeric, text, text, text, text, text) is
  'Changes one movement quantity and the stock difference in a single transaction. A receipt or return adds new minus old on the shelf it placed, when placement mode is adjust or set. An issue does the reverse. No location leaves the shelf alone and changes the stock book only. Refuses a negative cell, an issue past stock on hand, or a return past what the job can still take.';

revoke all on function public.correct_movement_quantity(uuid, numeric, text, text, text, text, text) from public;
grant execute on function public.correct_movement_quantity(uuid, numeric, text, text, text, text, text) to anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.correct_movement_quantity(uuid, numeric, text, text, text, text, text) to service_role;
  end if;
end $$;
