-- New and edited returns must name who returned the goods.
-- NOT VALID skips the existing rows, so the returns already stored stay unchanged.
alter table public.stock_movements
  add constraint stock_movements_return_needs_recipient
  check (type <> 'return' or char_length(btrim(recipient)) > 0)
  not valid;

comment on constraint stock_movements_return_needs_recipient on public.stock_movements is
  'A return must store who returned the goods. Added NOT VALID so existing returns are not rewritten.';
