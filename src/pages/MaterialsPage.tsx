import { useEffect, useMemo, useRef, useState } from "react";
import { MoreHorizontal, Plus, Printer, ScanLine, Search } from "lucide-react";

import { CatalogueMovementDialog } from "@/components/CatalogueMovementDialog";
import { CommonStar } from "@/components/CommonStar";
import { ScanSearchField } from "@/components/ScanSearchField";
import { EmptyState, PageHeader } from "@/components/common";
import { PriceComparison } from "@/components/PriceComparison";
import { SupplierTree } from "@/components/SupplierTree";
import { StickySearch } from "@/components/StickyToolbar";
import { SwipeRow } from "@/components/SwipeRow";
import { MaterialDetailDialog } from "@/components/MaterialDetailDialog";
import { MaterialDialog } from "@/components/MaterialDialog";
import { OptionSelect } from "@/components/OptionSelect";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ExGstPrice } from "@/components/ExGstPrice";
import { formatPricePair } from "@/lib/gst";
import { joinMeta, materialName } from "@/lib/format";
import { categoryPath, cheapestOffers, descendantIds, supplierName } from "@/lib/inventory/catalog";
import { branchUsesCategories, buildComparison, buildSupplierTree, findSupplierNode } from "@/lib/inventory/supplierTree";
import { CATALOGUE_PAGE_SIZE } from "@/lib/inventory/catalogueSearch";
import { textHasAllWords } from "@/lib/inventory/materialSearch";
import { consumableCategoryIds, formatQty, fromCents, onHandCentsByMaterial, stockedMaterialIds } from "@/lib/inventory/inventory";
import { queryCatalogue } from "@/lib/inventory/remote";
import { queueLabels } from "@/pages/LabelsPage";
import type { Material, MovementType, Supplier, SupplierProduct } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { replaceSearchParams, useSearchParams, pushSearchParams } from "@/lib/router";
import { useAppLayout } from "@/lib/layout";
import { ItemPane } from "@/components/ItemPane";
import { LoadMore } from "@/components/LoadMore";
import { VirtualList } from "@/components/VirtualList";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";

const NO_OFFERS: SupplierProduct[] = [];
const countFormat = new Intl.NumberFormat("en-US");

/** 物料目录（#/materials）。一页 50 条，筛选放在查询串里。 */
export function MaterialsPage() {
  const params = useSearchParams();
  const layout = useAppLayout();
  const { state } = useInventory();
  const queryParam = params.get("q") ?? "";
  const categoryId = params.get("category") ?? "";
  const branchId = params.get("branch") ?? "";
  const typeParam = params.get("type") ?? "";
  const supplierId = params.get("supplier") ?? "";
  const stockOnly = params.get("stock") === "1";
  const consumableOnly = params.get("consumable") === "1";
  const compareOn = params.get("compare") === "1";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const phoneList = layout !== "desktop";

  const [searchInput, setSearchInput] = useState(queryParam);
  const writtenQuery = useRef<string | null>(null);
  const [treeOpen, setTreeOpen] = useState(false);
  const [rows, setRows] = useState<Material[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Material | "new" | null>(null);
  const [acting, setActing] = useState<{ material: Material; type: MovementType } | null>(null);

  useEffect(() => {
    if (writtenQuery.current === null) {
      writtenQuery.current = queryParam;
      return;
    }
    if (queryParam === writtenQuery.current) return;
    writtenQuery.current = queryParam;
    setSearchInput(queryParam);
  }, [queryParam]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = searchInput.trim();
      if (next === writtenQuery.current) return;
      writtenQuery.current = next;
      replaceSearchParams((nextParams) => {
        if (next) nextParams.set("q", next);
        else nextParams.delete("q");
        nextParams.delete("page");
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const tree = useMemo(
    () => buildSupplierTree(state.categories, state.materials, state.supplierProducts, state.suppliers),
    [state.categories, state.materials, state.supplierProducts, state.suppliers],
  );
  const selectedNode = branchId ? findSupplierNode(tree, branchId) : null;
  const comparing = compareOn && !!selectedNode && selectedNode.depth > 0;
  const focusedSupplierId = selectedNode?.supplierId || supplierId || "";
  const activeCount = useMemo(() => state.materials.filter((material) => material.active).length, [state.materials]);
  const consumableIds = useMemo(() => consumableCategoryIds(state.categories), [state.categories]);
  const categoryFilterIds = useMemo(() => {
    const selected = categoryId ? descendantIds(state.categories, categoryId) : null;
    if (!consumableOnly) return selected ? [...selected] : null;
    if (!selected) return [...consumableIds];
    return [...selected].filter((id) => consumableIds.has(id));
  }, [categoryId, consumableIds, consumableOnly, state.categories]);
  const stockIds = useMemo(() => {
    if (!stockOnly) return null;
    const totals = onHandCentsByMaterial(state);
    const ids: string[] = [];
    for (const [id, cents] of totals) if (cents > 0) ids.push(id);
    return ids;
  }, [state, stockOnly]);
  const listQuery = useMemo(() => {
    if (comparing) return null;
    const nodeIds = selectedNode ? new Set(selectedNode.materialIds) : null;
    let supplier = supplierId || selectedNode?.supplierId || null;
    let categories = categoryFilterIds;
    let materials = stockIds;
    if (selectedNode?.supplierId && supplierId && supplierId !== selectedNode.supplierId) materials = [];
    if (selectedNode && selectedNode.depth > 0 && materials?.length !== 0) {
      if (branchUsesCategories(selectedNode, state.materials, state.supplierProducts)) {
        const cats = [...new Set(state.materials.filter((material) => nodeIds?.has(material.id)).map((material) => material.categoryId))];
        categories = categories ? cats.filter((id) => categories?.includes(id)) : cats;
      } else {
        const ids = selectedNode.materialIds;
        materials = stockIds ? ids.filter((id) => stockIds.includes(id)) : ids;
      }
    }
    return { search: queryParam, categoryIds: categories, supplierId: supplier, materialIds: materials };
  }, [categoryFilterIds, comparing, queryParam, selectedNode, state.materials, state.supplierProducts, stockIds, supplierId]);
  const listKey = listQuery
    ? `${listQuery.search}|${listQuery.supplierId ?? ""}|${listQuery.categoryIds?.join(",") ?? ""}|${listQuery.materialIds?.join(",") ?? ""}`
    : "compare";
  const [seenList, setSeenList] = useState(listKey);
  const [loadedPages, setLoadedPages] = useState(1);
  if (seenList !== listKey) {
    setSeenList(listKey);
    setLoadedPages(1);
  }
  const requestPage = phoneList ? (seenList === listKey ? loadedPages : 1) : page;

  useEffect(() => {
    if (!listQuery) {
      setLoading(false);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void queryCatalogue({
      search: listQuery.search,
      categoryIds: listQuery.categoryIds,
      supplierId: listQuery.supplierId,
      materialIds: listQuery.materialIds,
      page: requestPage - 1,
    }).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setError(result.error);
        setRows([]);
        setTotal(0);
      } else {
        setError(null);
        setRows((current) => {
          if (requestPage <= 1) return result.materials;
          const seen = new Set(current.map((row) => row.id));
          return [...current, ...result.materials.filter((row) => !seen.has(row.id))];
        });
        setTotal(result.total);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [attempt, listKey, listQuery, requestPage]);

  useEffect(() => {
    if (loading || error) return;
    const pages = Math.max(1, Math.ceil(total / CATALOGUE_PAGE_SIZE));
    if (page <= pages) return;
    replaceSearchParams((nextParams) => {
      if (pages <= 1) nextParams.delete("page");
      else nextParams.set("page", String(pages));
    });
  }, [error, loading, page, total]);

  const onHand = useMemo(() => onHandCentsByMaterial(state), [state]);
  const stocked = useMemo(() => stockedMaterialIds(state), [state]);
  const offersByMaterial = useMemo(() => {
    const wanted = new Set(rows.map((row) => row.id));
    const map = new Map<string, SupplierProduct[]>();
    for (const offer of state.supplierProducts) {
      if (!wanted.has(offer.materialId)) continue;
      const bucket = map.get(offer.materialId);
      if (bucket) bucket.push(offer);
      else map.set(offer.materialId, [offer]);
    }
    return map;
  }, [rows, state.supplierProducts]);

  const supplierOptions = useMemo(() => {
    const used = new Set(state.supplierProducts.map((offer) => offer.supplierId));
    const options = state.suppliers
      .filter((supplier) => used.has(supplier.id) || supplier.id === supplierId)
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, "en"))
      .map((supplier) => ({ value: supplier.id, label: supplier.name }));
    return [{ value: "all", label: "All suppliers" }, ...options];
  }, [state.supplierProducts, state.suppliers, supplierId]);

  function setParam(key: string, value: string) {
    replaceSearchParams((nextParams) => {
      if (value) nextParams.set(key, value);
      else nextParams.delete(key);
      nextParams.delete("page");
    });
  }

  function setPage(nextPage: number) {
    replaceSearchParams((nextParams) => {
      if (nextPage <= 1) nextParams.delete("page");
      else nextParams.set("page", String(nextPage));
    });
  }

  function openDetail(material: Material) {
    if (layout !== "desktop") {
      pushSearchParams((next) => next.set("item", material.id));
      return;
    }
    setDetailId(material.id);
  }

  function printLabels() {
    const ids = selectedNode
      ? selectedNode.materialIds
      : rows.map((material) => material.id);
    queueLabels(ids);
    window.location.hash = "#/labels";
  }

  function openAct(material: Material, type: MovementType) {
    if (layout !== "desktop") {
      window.location.hash = `#/move?type=${type}&material=${encodeURIComponent(material.id)}`;
      return;
    }
    setActing({ material, type });
  }

  function findMaterial(id: string | null): Material | null {
    if (!id) return null;
    return rows.find((material) => material.id === id) ?? state.materials.find((material) => material.id === id) ?? null;
  }

  const detail = findMaterial(layout === "desktop" ? detailId : params.get("item"));
  const filtersActive = !!(queryParam || categoryId || branchId || typeParam || supplierId || stockOnly || consumableOnly || compareOn);
  const comparison = useMemo(() => {
    if (!comparing || !selectedNode) return null;
    const selected = new Set(selectedNode.materialIds);
    let categories = selectedNode.categoryId
      ? [...descendantIds(state.categories, selectedNode.categoryId)]
      : [...new Set(state.materials.filter((material) => selected.has(material.id)).map((material) => material.categoryId))];
    if (categoryFilterIds) categories = categories.filter((id) => categoryFilterIds.includes(id));
    return buildComparison(state.materials, state.supplierProducts, state.suppliers, {
      categoryIds: categories,
      rValue: selectedNode.rating,
    });
  }, [categoryFilterIds, comparing, selectedNode, state.categories, state.materials, state.supplierProducts, state.suppliers]);
  const comparisonRows = useMemo(() => {
    if (!comparison) return [];
    const needle = queryParam.trim().toLowerCase();
    if (!needle) return comparison.rows;
    return comparison.rows.filter((row) => textHasAllWords(row.haystack, needle));
  }, [comparison, queryParam]);
  const pageCount = Math.max(1, Math.ceil(total / CATALOGUE_PAGE_SIZE));
  const start = total === 0 ? 0 : (page - 1) * CATALOGUE_PAGE_SIZE + 1;
  const end = Math.min(total, page * CATALOGUE_PAGE_SIZE);

  return (
    <div data-testid="catalogue-page">
      <PageHeader
        title="Products"
        subtitle={`${countFormat.format(comparison ? comparisonRows.length : total)} ${(comparison ? comparisonRows.length : total) === 1 ? "product" : "products"}`}
      />

      <div className="xl:grid xl:grid-cols-[212px_minmax(0,1fr)] xl:items-start xl:gap-3.5">
        <aside
          className="mb-4 hidden min-w-0 overflow-x-hidden overflow-y-auto rounded-2xl bg-white p-2 shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)] xl:sticky xl:z-20 xl:mb-0 xl:block"
          style={{
            top: "calc(var(--app-header-offset, 0px) + 0.75rem)",
            maxHeight: "calc(100dvh - var(--app-header-offset, 0px) - 1.5rem)",
          }}
        >
          <p className="mt-1 mb-1 px-2 text-[11px] font-semibold tracking-[0.06em] text-[#86868b] uppercase">Suppliers</p>
          <SupplierTree nodes={tree} total={activeCount} selectedId={branchId} onSelect={(id) => setParam("branch", id)} />
        </aside>

        <div className="min-w-0">
          <Sheet open={treeOpen} onOpenChange={setTreeOpen}>
            <SheetContent side="left" className="w-80">
              <SheetHeader>
                <SheetTitle>Suppliers</SheetTitle>
                <SheetDescription className="sr-only">Suppliers</SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
                <SupplierTree
                  nodes={tree}
                  total={activeCount}
                  selectedId={branchId}
                  onSelect={(id) => {
                    setParam("branch", id);
                    setTreeOpen(false);
                  }}
                />
              </div>
            </SheetContent>
          </Sheet>
          <StickySearch
            filtersActive={filtersActive}
            search={
              <div className="relative min-w-0 lg:hidden">
                <Search className="pointer-events-none absolute top-3.5 left-3 z-10 size-4 text-[#86868b]" aria-hidden />
                <ScanSearchField
                  id="catalogue-search"
                  value={searchInput}
                  onChange={setSearchInput}
                  materials={state.materials}
                  offers={state.supplierProducts}
                  onScan={openDetail}
                  clearOnScan
                  ariaLabel="Scan or search products"
                  placeholder="Search SKU, name or barcode"
                  testId="catalogue-search"
                  className="min-w-0"
                  inputClassName="h-11 rounded-xl border-transparent bg-[rgba(118,118,128,0.12)] pr-12 pl-9 shadow-none"
                />
                <button
                  type="button"
                  className="absolute top-0 right-0 z-10 grid size-11 place-items-center text-[#6e6e73]"
                  aria-label="Scan"
                  onClick={() => window.dispatchEvent(new Event("cz-open-scan"))}
                >
                  <ScanLine className="size-5" strokeWidth={1.75} />
                </button>
              </div>
            }
            mobileActions={(openFilters) => (
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex h-12 items-center rounded-[10px] bg-[rgba(0,0,0,0.06)] p-0.5" role="group" aria-label="Catalogue filters">
                  <button type="button" className={cn("h-11 min-w-11 rounded-[8px] px-3 text-[13px] font-medium", !stockOnly && !consumableOnly && "bg-white font-semibold shadow-sm")} onClick={() => { setParam("stock", ""); setParam("consumable", ""); }}>
                    All
                  </button>
                  <FilterToggle pressed={stockOnly} onClick={() => setParam("stock", stockOnly ? "" : "1")}>
                    In stock
                  </FilterToggle>
                  <FilterToggle pressed={consumableOnly} onClick={() => setParam("consumable", consumableOnly ? "" : "1")}>
                    Consumables
                  </FilterToggle>
                </div>
                <button type="button" className="h-11 px-2 text-[13px] font-medium text-[#0071e3]" onClick={openFilters}>
                  Filters
                </button>
              </div>
            )}
            filters={() => (
              <div className="grid min-w-0 gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex h-12 items-center rounded-[9px] bg-[rgba(0,0,0,0.06)] p-0.5 lg:h-8">
                  <button type="button" className={cn("h-11 min-w-11 rounded-[7px] px-3 text-[13px] lg:h-7 lg:min-w-0", !stockOnly && !consumableOnly && "bg-white font-semibold shadow-sm")} onClick={() => { setParam("stock", ""); setParam("consumable", ""); }}>
                    All
                  </button>
                  <FilterToggle pressed={stockOnly} onClick={() => setParam("stock", stockOnly ? "" : "1")} testId="filter-stock" className="lg:h-7 lg:min-w-0">
                    In stock
                  </FilterToggle>
                  <FilterToggle
                    pressed={consumableOnly}
                    onClick={() => setParam("consumable", consumableOnly ? "" : "1")}
                    testId="filter-consumable"
                    className="lg:h-7 lg:min-w-0"
                  >
                    Consumables
                  </FilterToggle>
                  </div>
                  <FilterToggle
                    pressed={compareOn}
                    onClick={() => setParam("compare", compareOn ? "" : "1")}
                    testId="compare-prices"
                    className="h-11 rounded-full bg-white px-3 shadow-[0_0_0_0.5px_rgba(0,0,0,0.08)] lg:h-8"
                  >
                    Compare prices
                  </FilterToggle>
                  <div className="w-full sm:w-56 xl:hidden">
                    <OptionSelect
                      label="Supplier"
                      value={supplierOptions.some((option) => option.value === (supplierId || "all")) ? supplierId || "all" : "all"}
                      onChange={(value) => setParam("supplier", value === "all" ? "" : value)}
                      options={supplierOptions}
                    />
                  </div>
                  <span className="hidden min-w-2 flex-1 lg:block" />
                  <Button type="button" variant="outline" className="hidden size-8 shrink-0 rounded-full bg-white px-0 shadow-[0_0_0_0.5px_rgba(0,0,0,0.08)] lg:inline-flex" aria-label="Print labels" onClick={printLabels}>
                    <Printer className="size-4" />
                  </Button>
                  <Button type="button" className="hidden h-8 shrink-0 rounded-full px-3.5 text-[13px] font-semibold lg:inline-flex" aria-label="Add material" onClick={() => setEditing("new")}>
                    <Plus className="size-3.5" />
                    Add
                  </Button>
                  {filtersActive ? (
                    <button
                      type="button"
                      className="h-11 px-1 text-sm text-[#0071e3]"
                      onClick={() => {
                        writtenQuery.current = "";
                        setSearchInput("");
                        replaceSearchParams((nextParams) => {
                          nextParams.delete("q");
                          nextParams.delete("category");
                          nextParams.delete("branch");
                          nextParams.delete("type");
                          nextParams.delete("supplier");
                          nextParams.delete("stock");
                          nextParams.delete("consumable");
                          nextParams.delete("compare");
                          nextParams.delete("page");
                        });
                      }}
                    >
                      Clear filters
                    </button>
                  ) : null}
                </div>
              </div>
            )}
          />

          {layout === "desktop" || error ? (
            <p className="mb-3 text-xs text-muted-foreground" data-testid="catalogue-summary">
              {comparison ? `${comparisonRows.length} ${comparisonRows.length === 1 ? "row" : "rows"}` : loading && rows.length === 0 ? "Loading products…" : `${start}–${end} of ${total}`}
              {error ? ` · ${error}` : ""}
            </p>
          ) : null}

          {error ? (
            <Button type="button" variant="outline" className="mb-3 h-10 bg-white" onClick={() => setAttempt((value) => value + 1)}>
              Try again
            </Button>
          ) : null}

          {comparison ? (
            <PriceComparison suppliers={comparison.suppliers} rows={comparisonRows} />
          ) : !loading && !error && rows.length === 0 ? (
            <EmptyState title={filtersActive ? "No materials match" : "The product list is empty"} />
          ) : rows.length === 0 ? null : (
            <>
              <div className={cn("hidden rounded-2xl bg-white shadow-[0_0_0_0.5px_rgba(0,0,0,0.05),0_16px_36px_-22px_rgba(0,0,0,0.28)] lg:block", loading && "opacity-60")}>
                <Table aria-label="Products" className="table-fixed">
                  <TableHeader>
                    <TableRow>
                      <TableHead className={focusedSupplierId ? "w-[24%]" : "w-[30%]"}>SKU / Name</TableHead>
                      <TableHead className={focusedSupplierId ? "w-[16%]" : "w-[18%]"}>Category</TableHead>
                      <TableHead className="w-[12%]">On hand</TableHead>
                      {focusedSupplierId ? <TableHead className="w-[12%]">Their code</TableHead> : null}
                      <TableHead className={focusedSupplierId ? "w-[14%]" : "w-[16%]"}>Price (ex GST)</TableHead>
                      <TableHead className={focusedSupplierId ? "w-[22%]" : "w-[24%]"}>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((material) => (
                      <TableRow key={material.id} data-testid="catalogue-row" data-sku={material.sku}>
                        <TableCell className="whitespace-normal">
                          <div className="flex items-start gap-1">
                            <CommonStar czCode={material.czCode} className="size-7 text-[15px]" />
                            <div className="min-w-0">
                              <button type="button" className="text-left text-[14px] font-semibold tracking-[-0.015em] break-words text-[#1d1d1f] hover:text-[#0071e3]" onClick={() => openDetail(material)}>
                                {materialName(material)}
                              </button>
                              <p className="mt-0.5 text-[12px] text-[#86868b] tabular-nums">{material.sku}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-normal text-[13px] font-medium break-words text-[#1d1d1f]">
                          <CategoryLines categories={state.categories} categoryId={material.categoryId} />
                        </TableCell>
                        <TableCell className="whitespace-normal tabular-nums">
                          {formatQty(fromCents(onHand.get(material.id) ?? 0))}{" "}
                          <span className="text-xs text-muted-foreground">{getUnit(material.unit).label}</span>
                          {stocked.has(material.id) ? null : (
                            <span className="mt-1 block text-[11px] text-muted-foreground">Never stocked</span>
                          )}
                        </TableCell>
                        {focusedSupplierId ? (
                          <TableCell className="whitespace-normal text-xs break-all" data-testid="their-code">
                            <TheirCode offers={offersByMaterial.get(material.id) ?? NO_OFFERS} supplierId={focusedSupplierId} />
                          </TableCell>
                        ) : null}
                        <TableCell className="whitespace-normal text-xs break-words" data-testid="offer-price">
                          <OfferPrice offers={offersByMaterial.get(material.id) ?? NO_OFFERS} suppliers={state.suppliers} supplierId={focusedSupplierId} />
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={<Button type="button" variant="ghost" size="icon" className="size-8 rounded-full" aria-label="Actions" />}
                            >
                              <MoreHorizontal className="size-4" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuItem onClick={() => openAct(material, "receipt")}>Receipt</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => openAct(material, "issue")}>Issue</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => openAct(material, "return")}>Return</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => setEditing(material)}>Edit</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <VirtualList
                items={rows}
                estimate={132}
                getKey={(material) => material.id}
                className={cn("oui-list lg:hidden", loading && rows.length === 0 && "opacity-60")}
                render={(material) => {
                  const qty = fromCents(onHand.get(material.id) ?? 0);
                  return (
                    <SwipeRow
                      className="oui-swipe"
                      actions={[
                        { label: "Issue", onClick: () => openAct(material, "issue") },
                        { label: "Receipt", onClick: () => openAct(material, "receipt"), tone: "neutral" },
                      ]}
                    >
                    <div data-testid="catalogue-row" data-sku={material.sku} className="catalogue-phone-line">
                      <CommonStar czCode={material.czCode} className="size-[26px] text-[15px]" />
                      <button type="button" className="min-w-0 overflow-hidden py-0.5 text-left" onClick={() => openDetail(material)}>
                        <h2 className="oui-name-2 text-[14.5px] font-semibold tracking-[-0.015em] text-[#1d1d1f]">{materialName(material)}</h2>
                        <p className="mt-0.5 truncate text-[12px] text-[#86868b]">
                          {joinMeta([material.sku, categoryLeaf(state.categories, material.categoryId)])}
                        </p>
                        <MobilePrice offers={offersByMaterial.get(material.id) ?? NO_OFFERS} suppliers={state.suppliers} />
                      </button>
                      <p className="catalogue-phone-qty">
                        <b>{formatQty(qty)}</b>
                        <span>{getUnit(material.unit).label}</span>
                      </p>
                    </div>
                    </SwipeRow>
                  );
                }}
              />
            </>
          )}

          {!comparison && total > 0 && layout === "desktop" ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Page {page} of {pageCount}
              </p>
              <div className="flex gap-2">
                <Button type="button" variant="outline" className="h-10 bg-white" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 bg-white"
                  disabled={page >= pageCount}
                  onClick={() => setPage(page + 1)}
                  data-testid="catalogue-next"
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
          {!comparison && phoneList && rows.length < total ? (
            <LoadMore label="Load more" loading={loading} onLoad={() => setLoadedPages((current) => current + 1)} testId="catalogue-more" />
          ) : null}
        </div>
      </div>

      {detail && layout === "desktop" ? (
        <MaterialDetailDialog
          key={detail.id}
          material={detail}
          onClose={() => setDetailId(null)}
          onAct={(type) => openAct(detail, type)}
          onEdit={() => {
            setEditing(detail);
            setDetailId(null);
          }}
        />
      ) : null}
      {detail && layout !== "desktop" ? (
        <ItemPane>
          <MaterialDetailDialog
            key={detail.id}
            presentation="screen"
            material={detail}
            onClose={() => pushSearchParams((next) => next.delete("item"))}
            onAct={(type) => openAct(detail, type)}
            onEdit={() => setEditing(detail)}
          />
        </ItemPane>
      ) : null}
      {acting ? (
        <CatalogueMovementDialog
          key={`${acting.type}:${acting.material.id}`}
          material={acting.material}
          type={acting.type}
          onClose={() => setActing(null)}
          onRecorded={() => setActing(null)}
        />
      ) : null}
      {editing ? (
        <MaterialDialog
          key={editing === "new" ? "new" : editing.id}
          material={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function FilterToggle({
  pressed,
  onClick,
  testId,
  className,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  testId?: string;
  className?: string;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        "h-11 min-w-11 rounded-[7px] px-3 text-[13px] font-medium",
        pressed ? "bg-white font-semibold text-[#1d1d1f] shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "text-[#1d1d1f]",
        className,
      )}
    >
      {children}
    </button>
  );
}

function offersForSupplier(offers: SupplierProduct[], supplierId: string): SupplierProduct[] {
  if (!supplierId) return offers;
  return offers.filter((offer) => offer.supplierId === supplierId);
}

function TheirCode({ offers, supplierId }: { offers: SupplierProduct[]; supplierId: string }) {
  const codes = offersForSupplier(offers, supplierId)
    .map((offer) => offer.supplierCode.trim())
    .filter((code) => code.length > 0);
  if (codes.length === 0) return <span className="text-muted-foreground">—</span>;
  return <span>{codes.join(" · ")}</span>;
}

function OfferPrice({ offers, suppliers, supplierId }: { offers: SupplierProduct[]; suppliers: Supplier[]; supplierId: string }) {
  const chosen = offersForSupplier(offers, supplierId);
  if (chosen.length === 0) return <span className="text-muted-foreground">No price yet</span>;
  if (supplierId) {
    return (
      <span className="grid gap-2">
        {chosen.map((offer) => (
          <ExGstPrice key={offer.id} amount={offer.priceExGst} />
        ))}
      </span>
    );
  }
  const best = cheapestOffers(chosen, chosen[0]?.materialId ?? "")[0];
  if (!best) return <span className="text-muted-foreground">No price yet</span>;
  return (
    <span className="grid gap-0.5">
      <span className="text-[#8e8e93]">{supplierName(suppliers, best.supplierId)}</span>
      <ExGstPrice amount={best.priceExGst} />
    </span>
  );
}

function categoryLeaf(categories: Parameters<typeof categoryPath>[0], categoryId: string): string {
  const path = categoryPath(categories, categoryId) || "Uncategorised";
  const parts = path.split(" / ");
  return parts[parts.length - 1] || path;
}

function CategoryLines({ categories, categoryId }: { categories: Parameters<typeof categoryPath>[0]; categoryId: string }) {
  const path = categoryPath(categories, categoryId) || "Uncategorised";
  const parts = path.split(" / ");
  const leaf = parts[parts.length - 1] || path;
  const parent = parts.length > 1 ? parts.slice(0, -1).join(" / ") : "";
  return (
    <span>
      <span className="block">{leaf}</span>
      {parent ? <span className="mt-0.5 block text-[12px] font-normal text-[#86868b]">{parent}</span> : null}
    </span>
  );
}

function MobilePrice({ offers, suppliers }: { offers: SupplierProduct[]; suppliers: Supplier[] }) {
  const best = cheapestOffers(offers, offers[0]?.materialId ?? "")[0];
  if (!best) return <span className="sr-only">Price (ex GST)</span>;
  return (
    <span className="mt-0.5 block truncate text-[12px] text-[#86868b]">
      <span className="sr-only">Price (ex GST) </span>
      {supplierName(suppliers, best.supplierId)} {formatPricePair(best.priceExGst)}
    </span>
  );
}
