import { useMemo, useState } from "react";

import { CommonStar } from "@/components/CommonStar";
import { ItemPane } from "@/components/ItemPane";
import { VirtualList } from "@/components/VirtualList";
import { MaterialDetailDialog } from "@/components/MaterialDetailDialog";
import { NeedsRestockMark } from "@/components/NeedsRestockMark";
import { EmptyState, PageHeader, ShowMore, useVisibleLimit } from "@/components/common";
import { ScanSearchField } from "@/components/ScanSearchField";
import { StickySearch } from "@/components/StickyToolbar";
import { SwipeRow } from "@/components/SwipeRow";
import { OptionSelect } from "@/components/OptionSelect";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { displayLocation, displayStoredText, joinMeta, locationText, materialName } from "@/lib/format";
import { categoryPath, categorySelectOptions, descendantIds, supplierCodesByMaterial } from "@/lib/inventory/catalog";
import { textHasAllWords } from "@/lib/inventory/materialSearch";
import { specSearchText, specSummary } from "@/lib/inventory/specs";
import {
  consumableCategoryIds,
  formatQty,
  fromCents,
  onHandCentsByMaterial,
  reorderShortfall,
  stockedMaterialIds,
} from "@/lib/inventory/inventory";
import type { MovementType } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { useAppLayout } from "@/lib/layout";
import { Link, pushSearchParams, useSearchParams } from "@/lib/router";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";

/** 库存（#/inventory?q=&category=&low=1）。 */
export function InventoryPage() {
  const params = useSearchParams();
  const layout = useAppLayout();
  const { state } = useInventory();
  const paramQuery = params.get("q") ?? "";
  const [query, setQuery] = useState(paramQuery);
  const [queryFromUrl, setQueryFromUrl] = useState(paramQuery);
  if (queryFromUrl !== paramQuery) {
    setQueryFromUrl(paramQuery);
    setQuery(paramQuery);
  }
  const [category, setCategory] = useState(params.get("category") ?? "all");
  const [location, setLocation] = useState("all");
  const [lowOnly, setLowOnly] = useState(params.get("low") === "1");
  const [showAll, setShowAll] = useState(false);

  const categories = useMemo(() => categorySelectOptions(state.categories), [state.categories]);
  const onHand = useMemo(() => onHandCentsByMaterial(state), [state]);
  const stockedIds = useMemo(() => stockedMaterialIds(state), [state]);
  const consumableIds = useMemo(() => consumableCategoryIds(state.categories), [state.categories]);
  const q = query.trim().toLowerCase();
  // 默认只看入过库的物料。搜索时包含全部在用物料，没入过库的也能被名字、SKU 或条码找到。
  const universe = useMemo(() => {
    if (showAll) return state.materials;
    if (q) return state.materials.filter((material) => material.active || stockedIds.has(material.id));
    return state.materials.filter((material) => stockedIds.has(material.id));
  }, [q, showAll, state.materials, stockedIds]);
  const locations = useMemo(
    () => ["all", ...new Set(universe.map((m) => locationText(m.location)))],
    [universe],
  );
  if (location !== "all" && !locations.includes(location)) {
    setLocation("all");
  }
  const categoryIds = useMemo(
    () => (category === "all" ? null : descendantIds(state.categories, category)),
    [category, state.categories],
  );
  const supplierCodes = useMemo(() => supplierCodesByMaterial(state.supplierProducts), [state.supplierProducts]);
  const indexed = useMemo(
    () =>
      universe.map((material) => ({
        material,
        stocked: stockedIds.has(material.id),
        consumable: consumableIds.has(material.categoryId),
        qty: fromCents(onHand.get(material.id) ?? 0),
        haystack: [
          material.sku,
          material.czCode,
          material.nameEn,
          material.nameZh,
          supplierCodes.get(material.id) ?? "",
          categoryPath(state.categories, material.categoryId),
          locationText(material.location),
          material.note,
          specSearchText(material.specs),
        ].join(" "),
      })),
    [consumableIds, onHand, state.categories, stockedIds, supplierCodes, universe],
  );

  const rows = useMemo(
    () =>
      indexed
        .filter(({ material, qty, haystack, stocked, consumable }) => {
          if (
            (categoryIds && !categoryIds.has(material.categoryId)) ||
            (location !== "all" && locationText(material.location) !== location) ||
            (lowOnly && reorderShortfall(material.minStock, qty, stocked, consumable) <= 0)
          )
            return false;
          return textHasAllWords(haystack, query);
        })
        .sort((a, b) => {
          // 需要补货的安装耗材排前面，其余按 SKU。非耗材和没入过库的不按缺货排。
          const rankA = reorderShortfall(a.material.minStock, a.qty, a.stocked, a.consumable) > 0 ? 0 : 1;
          const rankB = reorderShortfall(b.material.minStock, b.qty, b.stocked, b.consumable) > 0 ? 0 : 1;
          if (rankA !== rankB) return rankA - rankB;
          return a.material.sku.localeCompare(b.material.sku);
        }),
    [categoryIds, indexed, location, lowOnly, query],
  );
  const [visibleLimit, showMore] = useVisibleLimit(`${q}|${category}|${location}|${lowOnly}|${showAll}`);
  const visibleRows = rows.length > visibleLimit ? rows.slice(0, visibleLimit) : rows;

  return (
    <div>
      <PageHeader title="Inventory" />
      <StickySearch
        filtersActive={category !== "all" || location !== "all" || lowOnly || showAll}
        search={
          <ScanSearchField
            value={query}
            onChange={setQuery}
            materials={state.materials}
            offers={state.supplierProducts}
            onScan={(material) => {
              if (!stockedIds.has(material.id)) setShowAll(true);
              setQuery(material.sku);
            }}
            ariaLabel="Scan or search inventory"
            className="w-full min-w-0 lg:min-w-48 lg:flex-1"
          />
        }
        filters={() => (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <div className="w-full sm:w-56">
              <OptionSelect
                label="Category"
                value={category}
                onChange={setCategory}
                options={[{ value: "all", label: "All categories" }, ...categories]}
              />
            </div>
            <div className="w-full sm:w-48">
              <OptionSelect
                label="Location"
                value={location}
                onChange={setLocation}
                options={locations.map((l) => ({ value: l, label: l === "all" ? "All locations" : displayStoredText(displayLocation(l)) }))}
              />
            </div>
            <Button
              type="button"
              variant={lowOnly ? "default" : "outline"}
              className={cn("h-11", !lowOnly && "bg-white")}
              onClick={() => setLowOnly((value) => !value)}
              aria-pressed={lowOnly}
            >
              Below minimum only
            </Button>
            <Button
              type="button"
              variant={showAll ? "default" : "outline"}
              className={cn("h-11", !showAll && "bg-white")}
              onClick={() => setShowAll((value) => !value)}
              aria-pressed={showAll}
            >
              Show all materials
            </Button>
          </div>
        )}
      />
      <p className="mb-3 hidden text-xs text-muted-foreground lg:block">
        Showing {rows.length} / {universe.length}
      </p>
      {universe.length === 0 ? (
        <EmptyState title={state.materials.length === 0 ? "No materials yet" : "Nothing has been stocked yet"} />
      ) : rows.length === 0 ? (
        <EmptyState title="No materials match these filters">
          <button
            type="button"
            className="text-[#1f5f78]"
            onClick={() => {
              setQuery("");
              setCategory("all");
              setLocation("all");
              setLowOnly(false);
              setShowAll(false);
            }}
          >
            Clear filters
          </button>
        </EmptyState>
      ) : (
        <>
          <div className="hidden rounded-xl bg-white ring-1 ring-foreground/10 lg:block">
            <Table aria-label="Inventory" className="table-fixed">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[30%]">SKU / Name</TableHead>
                  <TableHead className="w-[22%]">Category</TableHead>
                  <TableHead className="w-[14%]">Location</TableHead>
                  <TableHead className="w-[14%]">On hand</TableHead>
                  <TableHead className="w-[8%]">Min</TableHead>
                  <TableHead className="w-[12%]">Record</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleRows.map(({ material, qty }) => (
                  <TableRow key={material.id}>
                    <TableCell>
                      <div className="flex items-start gap-1">
                        <CommonStar czCode={material.czCode} />
                        <NeedsRestockMark materialId={material.id} />
                        <div className="min-w-0">
                          <div className="font-medium">{materialName(material)}</div>
                          <SpecSummary specs={material.specs} />
                          <div className="mt-1 text-xs text-muted-foreground">{material.sku}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{categoryPath(state.categories, material.categoryId)}</TableCell>
                    <TableCell>{displayStoredText(displayLocation(material.location))}</TableCell>
                    <TableCell className="text-base font-semibold whitespace-nowrap tabular-nums">
                      {formatQty(qty)}{" "}
                      <span className="text-xs font-normal text-muted-foreground">{getUnit(material.unit).label}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">{formatQty(material.minStock)}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <MoveLink id={material.id} type="receipt" label="Receipt" />
                        <MoveLink id={material.id} type="issue" label="Issue" />
                        <MoveLink id={material.id} type="return" label="Return" />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <VirtualList
            items={visibleRows}
            estimate={168}
            getKey={({ material }) => material.id}
            className="lg:hidden"
            render={({ material, qty }) => (
              <SwipeRow
                actions={[
                  {
                    label: "Issue",
                    onClick: () => {
                      window.location.hash = `#/move?type=issue&material=${encodeURIComponent(material.id)}`;
                    },
                  },
                  {
                    label: "Receipt",
                    tone: "neutral",
                    onClick: () => {
                      window.location.hash = `#/move?type=receipt&material=${encodeURIComponent(material.id)}`;
                    },
                  },
                ]}
              >
              <div className="rounded-xl bg-white p-4 ring-1 ring-foreground/10">
                <div className="flex items-start gap-2">
                  <CommonStar czCode={material.czCode} />
                  <NeedsRestockMark materialId={material.id} />
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    onClick={() => pushSearchParams((next) => next.set("item", material.id))}
                  >
                    <p className="text-xs text-muted-foreground">{material.sku}</p>
                    <h2 className="oui-name-2 font-semibold">{materialName(material)}</h2>
                    <p className="text-xs text-muted-foreground">
                      {joinMeta([categoryPath(state.categories, material.categoryId), displayStoredText(locationText(material.location))])}
                    </p>
                    <p className="mt-3 text-3xl font-semibold whitespace-nowrap tabular-nums">
                      {formatQty(qty)}
                      <span className="ml-1 text-sm font-normal text-muted-foreground">{getUnit(material.unit).label}</span>
                    </p>
                  </button>
                </div>
              </div>
              </SwipeRow>
            )}
          />
          {rows.length > visibleRows.length ? <ShowMore onClick={showMore} /> : null}
        </>
      )}
      {layout !== "desktop" && params.get("item") ? (
        <InventoryItem itemId={params.get("item") ?? ""} />
      ) : null}
    </div>
  );
}

function InventoryItem({ itemId }: { itemId: string }) {
  const { state } = useInventory();
  const material = state.materials.find((item) => item.id === itemId);
  if (!material) return null;
  return (
    <ItemPane>
      <MaterialDetailDialog
        presentation="screen"
        material={material}
        onClose={() => pushSearchParams((next) => next.delete("item"))}
        onAct={(type) => {
          window.location.hash = `#/move?type=${type}&material=${encodeURIComponent(material.id)}`;
        }}
        onEdit={() => {
          window.location.hash = `#/materials?item=${encodeURIComponent(material.id)}`;
        }}
      />
    </ItemPane>
  );
}

function SpecSummary({ specs }: { specs: Record<string, unknown> }) {
  const summary = specSummary(specs);
  if (!summary) return null;
  return <p className="mt-0.5 text-xs leading-5 text-[#1f5f78]">{summary}</p>;
}

/** 跳到出入库页并预选物料和类型。 */
function MoveLink({ id, type, label, block }: { id: string; type: MovementType; label: string; block?: boolean }) {
  return (
    <Link
      href={`/move?type=${type}&material=${id}`}
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-9 bg-white", block && "w-full")}
    >
      {label}
    </Link>
  );
}
