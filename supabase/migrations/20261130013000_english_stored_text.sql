-- English labels for values the app used to store in Chinese.
-- Safe to run once, later, in the Supabase SQL editor. The app does not run this.
-- Until it runs, the app still reads the old Chinese values and shows the English words.
-- After it runs, the app only writes the English values.
-- Does not change material names, SKUs, quantities, or prices.

begin;

-- stock_movements.location_code is plain text, so update it directly.
update public.stock_movements
set location_code = 'Pipe Area'
where location_code = '水管区';

-- material_locations.location_code references storage_locations.code on update cascade.
update public.storage_locations
set code = 'Pipe Area',
    zone = 'Pipe Area',
    bay = 'Pipe Area'
where code = '水管区';

update public.material_locations
set location_code = 'Pipe Area'
where location_code = '水管区';

update public.storage_locations
set zone = 'Top Wall Racking'
where zone = '顶墙货架';

update public.storage_locations
set zone = 'Right Wall Racking'
where zone = '右墙货架';

update public.storage_locations
set zone = 'Front Wall Racking'
where zone = '前墙货架';

update public.storage_locations
set zone = 'Small Racking'
where zone = '小货架';

update public.storage_locations
set notes = 'Recycling bin'
where code = 'I1-1'
  and notes = '回收垃圾箱';

update public.storage_locations
set notes = 'Cleaning tools'
where code = 'I2-1'
  and notes = '清洁工具';

update public.stock_movements
set reference = 'Stocktake in'
where reference = '盘点入库';

update public.stock_movements
set reference = 'Stocktake out'
where reference = '盘点出库';

update public.stock_movements
set reference = 'Stock adjustment'
where reference = '库存调整';

update public.stock_movements
set reference = 'Placed on map'
where reference = '放入货位';

update public.stock_movements
set reference = 'Removed from map'
where reference = '移出货位';

update public.stock_movements
set job_number = 'Pending'
where job_number = '待补';

update public.stock_movements
set operator = 'Pending'
where operator = '待补';

update public.stock_movements
set recipient = 'Pending'
where recipient = '待补';

commit;
