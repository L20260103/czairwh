-- Bay L level 3 is drawn as one wide cell. L1-3 and L2-3 stay separate codes,
-- so removing the UI join draws them apart again. Nothing is added to stock.

update public.storage_locations
set notes = 'Grilles for PO14391, PO13164, PO13290, PO13859, PO14320, PO10557'
where code in ('L1-3', 'L2-3');
