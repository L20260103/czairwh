import { ExGstPrice } from "@/components/ExGstPrice";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ComparisonRow, PriceCell } from "@/lib/inventory/supplierTree";
import type { Supplier } from "@/lib/inventory/types";

function uniquePrices(cells: PriceCell[]): PriceCell[] {
  const unique = new Map<string, PriceCell>();
  for (const cell of cells) unique.set(`${cell.materialId}|${cell.price}|${cell.note}|${cell.code}`, cell);
  return [...unique.values()].sort((a, b) => a.price - b.price || a.code.localeCompare(b.code, "en") || a.note.localeCompare(b.note, "en"));
}

function PriceCells({ cells, supplierName }: { cells: PriceCell[]; supplierName?: string }) {
  return (
    <span className="grid gap-2">
      {uniquePrices(cells).map((cell) => (
        <span key={`${cell.materialId}|${cell.price}|${cell.note}|${cell.code}`}>
          {supplierName ? <span className="block text-[11px] text-[#8e8e93]">{supplierName}</span> : null}
          <ExGstPrice amount={cell.price} />
          {cell.note ? <span className="block text-[11px] text-[#8e8e93]">{cell.note}</span> : null}
        </span>
      ))}
    </span>
  );
}

/** 同一尺寸一行，每个供应商一列。没有这家的报价就空着。 */
export function PriceComparison({ suppliers, rows }: { suppliers: Supplier[]; rows: ComparisonRow[] }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">No prices to compare.</p>;
  return (
    <div data-testid="price-comparison">
      <div className="hidden rounded-xl bg-white ring-1 ring-foreground/10 lg:block">
        <Table className="min-w-[40rem]">
          <TableHeader>
            <TableRow>
              <TableHead>Specs</TableHead>
              {suppliers.map((supplier) => (
                <TableHead key={supplier.id}>{supplier.name} · Price (ex GST)</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} data-size={row.size}>
                <TableCell className="font-medium text-[#1c3144]">{row.size}</TableCell>
                {suppliers.map((supplier) => {
                  const prices = row.cells.get(supplier.id) ?? [];
                  return (
                    <TableCell key={supplier.id} className="align-top text-[#1c3144]">
                      {prices.length === 0 ? <span className="text-muted-foreground">—</span> : <PriceCells cells={prices} />}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="grid gap-2 lg:hidden">
        {rows.map((row) => (
          <li key={row.id} data-size={row.size} className="rounded-xl bg-white p-3 ring-1 ring-foreground/10">
            <p className="font-medium text-[#1c3144]">{row.size}</p>
            <div className="mt-2 grid gap-1 text-sm text-[#1c3144]">
              {suppliers.map((supplier) => {
                const prices = row.cells.get(supplier.id) ?? [];
                if (prices.length === 0) return null;
                return (
                  <p key={supplier.id}>
                    <PriceCells cells={prices} supplierName={supplier.name} />
                  </p>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
