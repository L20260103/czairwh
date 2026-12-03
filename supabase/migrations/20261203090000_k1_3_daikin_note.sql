-- K1-3 holds two Daikin units that are not tracked as stock.
-- The location note is the only change. No material or movement is created.

update public.storage_locations
set notes = '2 x Daikin FBA85BVMA'
where code = 'K1-3';
