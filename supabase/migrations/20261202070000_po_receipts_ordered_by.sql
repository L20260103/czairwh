-- Who placed the order. Existing receipts stay valid with a null.
alter table public.po_receipts
  add column if not exists ordered_by text;

alter table public.po_receipts
  drop constraint if exists po_receipts_ordered_by_len;

alter table public.po_receipts
  add constraint po_receipts_ordered_by_len
  check (ordered_by is null or char_length(btrim(ordered_by)) between 1 and 40);

comment on column public.po_receipts.ordered_by is
  'Who placed the order. Null on receipts recorded before this field existed.';
