import { useMemo, useState } from "react";

import { LoadMore } from "@/components/LoadMore";
import { EmptyState, PageHeader } from "@/components/common";
import { MobileDisclosure } from "@/components/MobileDisclosure";
import { ScanSearchField } from "@/components/ScanSearchField";
import { StickySearch, StickyToolbar } from "@/components/StickyToolbar";
import { OptionSelect } from "@/components/OptionSelect";
import { SupplierDialog } from "@/components/SupplierDialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ExGstPrice } from "@/components/ExGstPrice";
import { joinMeta, materialName } from "@/lib/format";
import { categoryPath, categorySelectOptions, descendantIds } from "@/lib/inventory/catalog";
import { textHasAllWords } from "@/lib/inventory/materialSearch";
import { specSearchText } from "@/lib/inventory/specs";
import type { Category, Material, Supplier, SupplierProduct } from "@/lib/inventory/types";
import { useAppLayout } from "@/lib/layout";
import { Link, usePathname } from "@/lib/router";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";

const PAGE_SIZE = 50;
const countFormat = new Intl.NumberFormat("en-US");

function formatCount(value: number): string {
  return countFormat.format(value);
}

/** 供应商（#/suppliers）和某一家的产品（#/suppliers/:id）。 */
export function SuppliersPage() {
  const pathname = usePathname();
  const prefix = "/suppliers/";
  if (pathname.startsWith(prefix)) {
    return <SupplierProductsPage supplierId={decodeURIComponent(pathname.slice(prefix.length))} />;
  }
  return <SupplierDirectory />;
}

function SupplierDirectory() {
  const { state } = useInventory();
  const [editing, setEditing] = useState<Supplier | "new" | null>(null);
  const suppliers = useMemo(
    () => state.suppliers.slice().sort((a, b) => a.name.localeCompare(b.name, "zh")),
    [state.suppliers],
  );
  const offerCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const offer of state.supplierProducts) {
      counts.set(offer.supplierId, (counts.get(offer.supplierId) ?? 0) + 1);
    }
    return counts;
  }, [state.supplierProducts]);

  return (
    <div>
      <PageHeader title="Suppliers" />
      <StickyToolbar>
        <Button className="h-11 px-4" onClick={() => setEditing("new")}>
          Add supplier
        </Button>
      </StickyToolbar>
      {suppliers.length === 0 ? (
        <EmptyState title="No suppliers yet" />
      ) : (
        <ul className="grid gap-3">
          {suppliers.map((supplier) => {
            const count = offerCounts.get(supplier.id) ?? 0;
            return (
              <li key={supplier.id} className="rounded-xl bg-white p-4 ring-1 ring-foreground/10">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-semibold">{supplier.name}</h2>
                    <p className="mt-1 text-sm text-muted-foreground max-lg:hidden">{supplier.contact || "No contact details"}</p>
                    {supplier.notes ? <p className="mt-1 text-sm max-lg:hidden">{supplier.notes}</p> : null}
                    <p className="mt-2 text-sm tabular-nums text-[#1c3144]">{formatCount(count)} prices</p>
                    <div className="mt-2 lg:hidden">
                      <MobileDisclosure title="Details">
                        <p className="text-sm text-muted-foreground">{supplier.contact || "No contact details"}</p>
                        {supplier.notes ? <p className="mt-1 text-sm">{supplier.notes}</p> : null}
                      </MobileDisclosure>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" className="h-10 bg-white" onClick={() => setEditing(supplier)}>
                      Edit
                    </Button>
                    <Link
                      href={`/suppliers/${supplier.id}`}
                      className={cn(buttonVariants({ variant: "outline" }), "h-10 bg-white px-3")}
                    >
                      View products
                    </Link>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing ? (
        <SupplierDialog
          key={editing === "new" ? "new" : editing.id}
          supplier={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

interface ProductRow {
  offer: SupplierProduct;
  material: Material | undefined;
  category: string;
  productName: string;
  haystack: string;
}

function SupplierProductsPage({ supplierId }: { supplierId: string }) {
  const { state } = useInventory();
  const supplier = state.suppliers.find((item) => item.id === supplierId);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const layout = useAppLayout();
  const [page, setPage] = useState(1);
  const relatedCategoryIds = useMemo(
    () => supplierRelatedCategoryIds(state.categories, state.materials, state.supplierProducts, supplierId),
    [state.categories, state.materials, state.supplierProducts, supplierId],
  );
  const categories = useMemo(
    () => categorySelectOptions(state.categories).filter((option) => relatedCategoryIds.has(option.value)),
    [relatedCategoryIds, state.categories],
  );
  if (category !== "all" && !relatedCategoryIds.has(category)) setCategory("all");
  const rows = useMemo(() => buildProductRows(state.categories, state.materials, state.supplierProducts, supplierId), [
    state.categories,
    state.materials,
    state.supplierProducts,
    supplierId,
  ]);
  const categoryIds = useMemo(
    () => (category === "all" ? null : descendantIds(state.categories, category)),
    [category, state.categories],
  );
  const q = query.trim().toLowerCase();
  const filterKey = `${q}|${category}`;
  const [seenKey, setSeenKey] = useState(filterKey);
  if (seenKey !== filterKey) {
    setSeenKey(filterKey);
    setPage(1);
  }
  const activePage = seenKey === filterKey ? page : 1;
  const filtered = useMemo(() => {
    return rows
      .filter((row) => {
        if (categoryIds && (!row.material || !categoryIds.has(row.material.categoryId))) return false;
        return textHasAllWords(row.haystack, q);
      })
      .sort((a, b) => {
        const byName = a.productName.localeCompare(b.productName, "zh");
        if (byName !== 0) return byName;
        const byCode = a.offer.supplierCode.localeCompare(b.offer.supplierCode, "zh");
        if (byCode !== 0) return byCode;
        return a.offer.id.localeCompare(b.offer.id);
      });
  }, [categoryIds, q, rows]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (seenKey === filterKey && page > pageCount) setPage(pageCount);
  const current = Math.min(activePage, pageCount);
  const start = (current - 1) * PAGE_SIZE;
  const phone = layout !== "desktop";
  const visible = phone ? filtered.slice(0, current * PAGE_SIZE) : filtered.slice(start, start + PAGE_SIZE);

  if (!supplier) {
    return (
      <div>
        <BackLink />
        <EmptyState title="Supplier not found">
          <Link href="/suppliers" className="text-[#0071e3]">
            Back to suppliers
          </Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <div>
      <BackLink />
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1c3144]">{supplier.name}</h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground max-lg:hidden">
            {joinMeta([supplier.contact || "No contact details", supplier.notes])}
          </p>
          <div className="mt-2 lg:hidden">
            <MobileDisclosure title="Details">
              <p className="text-sm text-muted-foreground">{joinMeta([supplier.contact || "No contact details", supplier.notes])}</p>
            </MobileDisclosure>
          </div>
          <p className="mt-1 text-sm tabular-nums text-[#1c3144]">{formatCount(rows.length)} prices</p>
        </div>
        <Button variant="outline" className="h-10 bg-white" onClick={() => setEditing(true)}>
          Edit
        </Button>
      </div>
      <StickySearch
        filtersActive={category !== "all"}
        search={
          <ScanSearchField
            value={query}
            onChange={setQuery}
            materials={state.materials}
            offers={state.supplierProducts}
            onScan={(material) => {
              const offer = state.supplierProducts.find(
                (item) => item.supplierId === supplierId && item.materialId === material.id,
              );
              setQuery(offer?.supplierCode || material.sku);
            }}
            ariaLabel="Scan or search supplier products"
          />
        }
        filters={() => (
          <OptionSelect
            label="Category"
            value={category}
            onChange={setCategory}
            options={[{ value: "all", label: "All categories" }, ...categories]}
          />
        )}
      />
      {layout === "desktop" ? (
        <p className="mb-3 text-xs text-muted-foreground">
          {filtered.length === 0
            ? `Showing 0 / ${formatCount(rows.length)}`
            : `Showing ${formatCount(start + 1)}–${formatCount(start + visible.length)} / ${formatCount(filtered.length)}`}
        </p>
      ) : null}
      {rows.length === 0 ? (
        <EmptyState title="This supplier has no prices yet" />
      ) : filtered.length === 0 ? (
        <EmptyState title="No products match these filters">
          <button
            type="button"
            className="text-[#0071e3]"
            onClick={() => {
              setQuery("");
              setCategory("all");
            }}
          >
            Clear filters
          </button>
        </EmptyState>
      ) : (
        <>
          <ProductTable rows={visible} />
          <ProductCards rows={visible} />
          {phone && visible.length < filtered.length ? (
            <LoadMore label="Load more" onLoad={() => setPage(current + 1)} testId="supplier-more" />
          ) : null}
          <nav className={cn("mt-4 flex flex-wrap items-center justify-center gap-3", phone && "hidden")} aria-label="Pagination">
            <Button
              type="button"
              variant="outline"
              className="h-10 bg-white"
              disabled={current <= 1}
              onClick={() => setPage(current - 1)}
            >
              Previous
            </Button>
            <p className="text-sm tabular-nums text-[#1c3144]">
              Page {current} of {pageCount}
            </p>
            <Button
              type="button"
              variant="outline"
              className="h-10 bg-white"
              disabled={current >= pageCount}
              onClick={() => setPage(current + 1)}
            >
              Next
            </Button>
          </nav>
        </>
      )}
      {editing ? <SupplierDialog supplier={supplier} onClose={() => setEditing(false)} /> : null}
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/suppliers" className="mb-3 inline-block text-sm text-[#0071e3]">
      Back to suppliers
    </Link>
  );
}

function ProductTable({ rows }: { rows: ProductRow[] }) {
  return (
    <div className="hidden rounded-xl bg-white ring-1 ring-foreground/10 lg:block">
      <Table aria-label="Supplier products" className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[16%]">Code</TableHead>
            <TableHead className="w-[40%]">Product</TableHead>
            <TableHead className="w-[22%]">Category</TableHead>
            <TableHead className="w-[22%]">Price (ex GST)</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.offer.id}>
              <TableCell className="break-all whitespace-normal">{row.offer.supplierCode || "—"}</TableCell>
              <TableCell>
                <ProductName row={row} />
              </TableCell>
              <TableCell>{row.material ? row.category || "Uncategorised" : "—"}</TableCell>
              <TableCell className="whitespace-normal"><ExGstPrice amount={row.offer.priceExGst} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function ProductCards({ rows }: { rows: ProductRow[] }) {
  return (
    <ul className="grid gap-3 lg:hidden">
      {rows.map((row) => (
        <li key={row.offer.id} className="rounded-xl bg-white p-4 ring-1 ring-foreground/10">
          <ProductName row={row} />
          <p className="mt-1 text-sm text-muted-foreground">
            {joinMeta([row.offer.supplierCode || "No code", row.material ? row.category || "Uncategorised" : "—"])}
          </p>
          <p className="mt-2 text-sm">
            <span className="block text-[11px] leading-4 text-[#8e8e93]">Price (ex GST)</span>
            <ExGstPrice amount={row.offer.priceExGst} />
          </p>
        </li>
      ))}
    </ul>
  );
}

function ProductName({ row }: { row: ProductRow }) {
  const supplierName = row.offer.supplierProductName.trim();
  const alreadyShown = row.material ? row.productName.toLowerCase().includes(supplierName.toLowerCase()) : false;
  return (
    <div>
      <div className="font-medium">
        {row.material ? materialName(row.material) : "Missing material"}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {joinMeta([row.material?.sku, supplierName && !alreadyShown ? supplierName : ""])}
      </p>
    </div>
  );
}

/** 这家供应商的产品所在类别，以及这些类别的上级，供下拉只列出相关分支。 */
function supplierRelatedCategoryIds(
  categories: Category[],
  materials: Material[],
  offers: SupplierProduct[],
  supplierId: string,
): Set<string> {
  const categoryByMaterial = new Map(materials.map((material) => [material.id, material.categoryId]));
  const byId = new Map(categories.map((category) => [category.id, category]));
  const keep = new Set<string>();
  for (const offer of offers) {
    if (offer.supplierId !== supplierId) continue;
    const categoryId = categoryByMaterial.get(offer.materialId);
    if (!categoryId) continue;
    let current = byId.get(categoryId);
    const seen = new Set<string>();
    while (current && !seen.has(current.id)) {
      seen.add(current.id);
      keep.add(current.id);
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
  }
  return keep;
}

function buildProductRows(
  categories: Category[],
  materials: Material[],
  offers: SupplierProduct[],
  supplierId: string,
): ProductRow[] {
  const materialsById = new Map(materials.map((material) => [material.id, material]));
  const paths = new Map(categories.map((category) => [category.id, categoryPath(categories, category.id)]));
  const rows: ProductRow[] = [];
  for (const offer of offers) {
    if (offer.supplierId !== supplierId) continue;
    const material = materialsById.get(offer.materialId);
    const productName = material ? materialName(material) : "";
    rows.push({
      offer,
      material,
      category: material ? paths.get(material.categoryId) ?? "" : "",
      productName,
      haystack: [
        offer.supplierCode,
        offer.supplierProductName,
        material?.sku ?? "",
        material?.czCode ?? "",
        material?.nameEn ?? "",
        material?.nameZh ?? "",
        material ? specSearchText(material.specs) : "",
      ]
        .join(" ")
        .toLowerCase(),
    });
  }
  return rows;
}
