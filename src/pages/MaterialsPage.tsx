import { useEffect, useMemo, useRef, useState } from "react";

import { CatalogueMovementDialog } from "@/components/CatalogueMovementDialog";
import { CommonStar } from "@/components/CommonStar";
import { ScanSearchField } from "@/components/ScanSearchField";
import { EmptyState, PageHeader } from "@/components/common";
import { PriceComparison } from "@/components/PriceComparison";
import { SupplierTree } from "@/components/SupplierTree";
import { LocationChips } from "@/components/LocationChips";
import { StickySearch } from "@/components/StickyToolbar";
import { MaterialDetailDialog } from "@/components/MaterialDetailDialog";
import { MaterialDialog } from "@/components/MaterialDialog";
import { OptionSelect } from "@/components/OptionSelect";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { displayStoredText, formatAud, joinMeta, locationText, materialName, movementTypeLabel } from "@/lib/format";
import { categoryPath, cheapestOffers, descendantIds, supplierName } from "@/lib/inventory/catalog";
import { COMPARE_OPTIONS, branchUsesCategories, buildComparison, buildSupplierTree, compareKindForNode, findSupplierNode, impliedCompare } from "@/lib/inventory/supplierTree";
import { CATALOGUE_PAGE_SIZE } from "@/lib/inventory/catalogueSearch";
import { consumableCategoryIds, formatQty, fromCents, onHandCentsByMaterial, stockedMaterialIds } from "@/lib/inventory/inventory";
import { queryCatalogue } from "@/lib/inventory/remote";
import { queueLabels } from "@/pages/LabelsPage";
import { specSummary } from "@/lib/inventory/specs";
import type { Material, MovementType, Supplier, SupplierProduct } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { replaceSearchParams, useSearchParams } from "@/lib/router";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";

const NO_OFFERS: SupplierProduct[] = [];

/** 物料目录（#/materials）。一页 50 条，筛选放在查询串里。 */
export function MaterialsPage() {
  const params = useSearchParams();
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
  const nodeKind = selectedNode ? compareKindForNode(selectedNode) ?? "" : "";
  const compareKey = compareOn ? typeParam || nodeKind || impliedCompare(queryParam) || "" : "";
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
    if (compareKey) return null;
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
  }, [categoryFilterIds, compareKey, queryParam, selectedNode, state.materials, state.supplierProducts, stockIds, supplierId]);
  const listKey = listQuery
    ? `${listQuery.search}|${listQuery.supplierId ?? ""}|${listQuery.categoryIds?.join(",") ?? ""}|${listQuery.materialIds?.join(",") ?? ""}`
    : "compare";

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
      page: page - 1,
    }).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setError(result.error);
        setRows([]);
        setTotal(0);
      } else {
        setError(null);
        setRows(result.materials);
        setTotal(result.total);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [attempt, listKey, listQuery, page]);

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
    setActing({ material, type });
  }

  function findMaterial(id: string | null): Material | null {
    if (!id) return null;
    return rows.find((material) => material.id === id) ?? state.materials.find((material) => material.id === id) ?? null;
  }

  const detail = findMaterial(detailId);
  const selectedCategory = state.categories.find((category) => category.id === categoryId);
  const filtersActive = !!(queryParam || categoryId || branchId || typeParam || supplierId || stockOnly || consumableOnly || compareOn);
  const comparison = useMemo(() => {
    if (!compareKey) return null;
    const supplier = selectedNode?.supplierId || supplierId || null;
    let categories: string[] | null = null;
    if (selectedNode && selectedNode.depth > 0 && !typeParam) {
      const ids = new Set(selectedNode.materialIds);
      categories = [...new Set(state.materials.filter((material) => ids.has(material.id)).map((material) => material.categoryId))];
    }
    if (categoryFilterIds) {
      categories = categories ? categories.filter((id) => categoryFilterIds.includes(id)) : [...categoryFilterIds];
    }
    return buildComparison(compareKey, state.categories, state.materials, state.supplierProducts, state.suppliers, {
      supplierId: supplier,
      categoryIds: categories,
    });
  }, [categoryFilterIds, compareKey, selectedNode, state.categories, state.materials, state.supplierProducts, state.suppliers, supplierId, typeParam]);
  const comparisonRows = useMemo(() => {
    if (!comparison) return [];
    const needle = queryParam.trim().toLowerCase().replace(/pair coil|semi[- ]rigid|nude duct|nude|spiral|thermal ducting \(insulated\)|thermal|insulated|r0\.?6|r1\.?5|r1(\.0)?|\br2\b/g, "").trim();
    if (!needle) return comparison.rows;
    return comparison.rows.filter((row) => row.haystack.includes(needle));
  }, [comparison, queryParam]);
  const pageCount = Math.max(1, Math.ceil(total / CATALOGUE_PAGE_SIZE));
  const start = total === 0 ? 0 : (page - 1) * CATALOGUE_PAGE_SIZE + 1;
  const end = Math.min(total, page * CATALOGUE_PAGE_SIZE);

  return (
    <div data-testid="catalogue-page">
      <PageHeader title="Products">
        Find materials by category, supplier, stock, and specs, {CATALOGUE_PAGE_SIZE} per page. Open a name for stock, prices, and history. Receipts, issues, and returns use the same ledger. An issue cannot exceed on-hand stock.
      </PageHeader>

      <div className="xl:grid xl:grid-cols-[16rem_minmax(0,1fr)] xl:items-start xl:gap-4">
        <aside
          className="mb-4 hidden min-w-0 overflow-x-hidden overflow-y-auto rounded-xl bg-white p-3 ring-1 ring-foreground/10 xl:sticky xl:z-20 xl:mb-0 xl:block"
          style={{
            top: "calc(var(--app-header-offset, 0px) + 0.75rem)",
            maxHeight: "calc(100dvh - var(--app-header-offset, 0px) - 1.5rem)",
          }}
        >
          <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">Suppliers</p>
          <SupplierTree nodes={tree} total={activeCount} selectedId={branchId} onSelect={(id) => setParam("branch", id)} />
        </aside>

        <div className="min-w-0">
          <Sheet open={treeOpen} onOpenChange={setTreeOpen}>
            <SheetContent side="left" className="w-80">
              <SheetHeader>
                <SheetTitle>Suppliers</SheetTitle>
                <SheetDescription>Choose a supplier, then a product type. A material sold by several suppliers is listed under each of them.</SheetDescription>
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
            search={
              <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                <ScanSearchField
                  id="catalogue-search"
                  value={searchInput}
                  onChange={setSearchInput}
                  materials={state.materials}
                  offers={state.supplierProducts}
                  onScan={openDetail}
                  clearOnScan
                  ariaLabel="Scan or search products"
                  testId="catalogue-search"
                  className="min-w-0 sm:flex-1"
                />
                <Button className="hidden h-11 shrink-0 px-4 sm:inline-flex" onClick={() => setEditing("new")}>
                  Add material
                </Button>
                <Button type="button" variant="outline" className="h-11 shrink-0 bg-white px-4" onClick={printLabels}>
                  Print labels
                </Button>
              </div>
            }
            filters={() => (
              <div className="grid min-w-0 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 w-full justify-between bg-white xl:hidden"
                  onClick={() => setTreeOpen(true)}
                >
                  <span className="truncate">
                    {selectedNode ? selectedNode.label : selectedCategory ? categoryPath(state.categories, selectedCategory.id) : "All suppliers"}
                  </span>
                  <span className="text-xs text-muted-foreground">Filter</span>
                </Button>
                <div className="flex flex-col gap-2 sm:hidden">
                  <Button className="h-11" onClick={() => setEditing("new")}>
                    Add material
                  </Button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-full sm:w-64">
                    <OptionSelect
                      label="Type"
                      value={COMPARE_OPTIONS.some((option) => option.value === (typeParam || "all")) ? typeParam || "all" : "all"}
                      onChange={(value) => setParam("type", value === "all" ? "" : value)}
                      options={COMPARE_OPTIONS}
                    />
                  </div>
                  <div className="w-full sm:w-56">
                    <OptionSelect
                      label="Supplier"
                      value={supplierOptions.some((option) => option.value === (supplierId || "all")) ? supplierId || "all" : "all"}
                      onChange={(value) => setParam("supplier", value === "all" ? "" : value)}
                      options={supplierOptions}
                    />
                  </div>
                  <FilterToggle pressed={compareOn} onClick={() => setParam("compare", compareOn ? "" : "1")} testId="compare-prices">
                    Compare prices
                  </FilterToggle>
                  <FilterToggle pressed={stockOnly} onClick={() => setParam("stock", stockOnly ? "" : "1")} testId="filter-stock">
                    In stock only
                  </FilterToggle>
                  <FilterToggle
                    pressed={consumableOnly}
                    onClick={() => setParam("consumable", consumableOnly ? "" : "1")}
                    testId="filter-consumable"
                  >
                    Consumables only
                  </FilterToggle>
                  {filtersActive ? (
                    <button
                      type="button"
                      className="h-11 px-1 text-sm text-[#1f5f78]"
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

          <p className="mb-3 text-xs text-muted-foreground" data-testid="catalogue-summary">
            {comparison ? `${comparisonRows.length} ${comparisonRows.length === 1 ? "size" : "sizes"}` : loading ? "Loading products…" : `${start}–${end} of ${total}`}
            {error ? ` · ${error}` : ""}
          </p>

          {error ? (
            <Button type="button" variant="outline" className="mb-3 h-10 bg-white" onClick={() => setAttempt((value) => value + 1)}>
              Try again
            </Button>
          ) : null}

          {compareOn && !compareKey ? (
            <p className="mb-3 text-sm text-muted-foreground">Select a supplier category or a product type to compare prices.</p>
          ) : null}

          {comparison ? (
            <PriceComparison suppliers={comparison.suppliers} rows={comparisonRows} />
          ) : !loading && !error && rows.length === 0 ? (
            <EmptyState title={filtersActive ? "No materials match" : "The product list is empty"}>
              {filtersActive ? "Try a different search, or clear the filters." : "Choose Add material for the first one. Add a category first if you do not have any."}
            </EmptyState>
          ) : rows.length === 0 ? null : (
            <>
              <div className={cn("hidden rounded-xl bg-white ring-1 ring-foreground/10 lg:block", loading && "opacity-60")}>
                <Table aria-label="Products" className="table-fixed">
                  <TableHeader>
                    <TableRow>
                      <TableHead className={focusedSupplierId ? "w-[24%]" : "w-[30%]"}>SKU / Name</TableHead>
                      <TableHead className={focusedSupplierId ? "w-[16%]" : "w-[18%]"}>Category</TableHead>
                      <TableHead className="w-[12%]">On hand</TableHead>
                      {focusedSupplierId ? <TableHead className="w-[12%]">Their code</TableHead> : null}
                      <TableHead className={focusedSupplierId ? "w-[14%]" : "w-[16%]"}>Price</TableHead>
                      <TableHead className={focusedSupplierId ? "w-[22%]" : "w-[24%]"}>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((material) => (
                      <TableRow key={material.id} data-testid="catalogue-row" data-sku={material.sku}>
                        <TableCell className="whitespace-normal">
                          <div className="flex items-start gap-1">
                            <CommonStar czCode={material.czCode} />
                            <div className="min-w-0">
                              <button type="button" className="text-left font-medium break-words text-[#1c3144] hover:text-[#1f5f78]" onClick={() => openDetail(material)}>
                                {materialName(material)}
                              </button>
                              <SpecLine specs={material.specs} />
                              <p className="mt-1 text-xs break-all text-muted-foreground">{material.sku}</p>
                              <div className="mt-1">
                                <LocationChips materialId={material.id} />
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-normal text-xs break-words text-muted-foreground">
                          {categoryPath(state.categories, material.categoryId) || "Uncategorised"}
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
                          <div className="flex flex-wrap gap-1">
                            <ActButtons onAct={(type) => openAct(material, type)} />
                            <Button type="button" variant="outline" size="sm" className="h-9 bg-white" onClick={() => setEditing(material)}>
                              Edit
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ul className={cn("grid gap-3 lg:hidden", loading && "opacity-60")}>
                {rows.map((material) => {
                  const summary = specSummary(material.specs);
                  return (
                    <li key={material.id} data-testid="catalogue-row" data-sku={material.sku} className="rounded-xl bg-white p-4 ring-1 ring-foreground/10">
                      <div className="flex items-start gap-2">
                        <CommonStar czCode={material.czCode} />
                        <button type="button" className="min-w-0 text-left" onClick={() => openDetail(material)}>
                          <p className="text-xs text-muted-foreground">{material.sku}</p>
                          <h2 className="font-semibold text-[#1c3144]">{materialName(material)}</h2>
                        </button>
                      </div>
                      {summary ? <p className="mt-1 text-sm leading-5 text-[#1f5f78]">{summary}</p> : null}
                      <p className="mt-1 text-xs text-muted-foreground">
                        {joinMeta([
                          categoryPath(state.categories, material.categoryId) || "Uncategorised",
                          displayStoredText(locationText(material.location)),
                        ])}
                      </p>
                      <div className="mt-1">
                        <LocationChips materialId={material.id} />
                      </div>
                      <p className="mt-2 text-2xl font-semibold whitespace-nowrap tabular-nums text-[#1c3144]">
                        {formatQty(fromCents(onHand.get(material.id) ?? 0))}
                        <span className="ml-1 text-sm font-normal text-muted-foreground">{getUnit(material.unit).label}</span>
                      </p>
                      {stocked.has(material.id) ? null : <p className="text-[11px] text-muted-foreground">Never stocked</p>}
                      {focusedSupplierId ? (
                        <p className="mt-1 text-xs" data-testid="their-code">
                          <span className="text-muted-foreground">Their code: </span>
                          <TheirCode offers={offersByMaterial.get(material.id) ?? NO_OFFERS} supplierId={focusedSupplierId} />
                        </p>
                      ) : null}
                      <div className="mt-1 text-xs" data-testid="offer-price">
                        <OfferPrice offers={offersByMaterial.get(material.id) ?? NO_OFFERS} suppliers={state.suppliers} supplierId={focusedSupplierId} />
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        <ActButtons block onAct={(type) => openAct(material, type)} />
                      </div>
                      <Button type="button" variant="outline" className="mt-2 h-9 w-full bg-white" onClick={() => setEditing(material)}>
                        Edit
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {!comparison && total > 0 ? (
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
        </div>
      </div>

      {detail ? (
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
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  testId: string;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        "h-11 rounded-lg border px-3 text-sm",
        pressed ? "border-[#1f5f78] bg-[#e7f2f6] font-medium text-[#1f5f78]" : "border-[#d5dee6] bg-white text-[#1c3144]",
      )}
    >
      {children}
    </button>
  );
}

function ActButtons({ onAct, block }: { onAct: (type: MovementType) => void; block?: boolean }) {
  return (
    <>
      {(["receipt", "issue", "return"] as const).map((type) => (
        <Button
          key={type}
          type="button"
          variant="outline"
          size="sm"
          className={cn("h-9 bg-white", block && "w-full")}
          onClick={() => onAct(type)}
        >
          {movementTypeLabel(type)}
        </Button>
      ))}
    </>
  );
}

function SpecLine({ specs }: { specs: Material["specs"] }) {
  const summary = specSummary(specs);
  if (!summary) return null;
  return <p className="mt-0.5 text-xs leading-5 text-[#1f5f78]">{summary}</p>;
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
    return <span>{chosen.map((offer) => `${formatAud(offer.priceExGst)} ex GST`).join(" · ")}</span>;
  }
  const best = cheapestOffers(chosen, chosen[0]?.materialId ?? "")[0];
  if (!best) return <span className="text-muted-foreground">No price yet</span>;
  return (
    <span>
      {supplierName(suppliers, best.supplierId)} · {formatAud(best.priceExGst)} ex GST
    </span>
  );
}
