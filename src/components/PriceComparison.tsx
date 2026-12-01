import { formatAud } from "@/lib/format";
import type { ComparisonRow, PriceCell } from "@/lib/inventory/supplierTree";
import type { Supplier } from "@/lib/inventory/types";

function cellText(cells: PriceCell[]): string {
  const unique = new Map<string, PriceCell>();
  for (const cell of cells) unique.set(`${cell.price}|${cell.note}|${cell.code}`, cell);
  return [...unique.values()]
    .sort((a, b) => a.price - b.price || a.note.localeCompare(b.note, "en"))
    .map((cell) => (cell.note ? `${formatAud(cell.price)} ${cell.note}` : formatAud(cell.price)))
    .join(" · ");
}

/** 同一尺寸一行，每个供应商一列。没有这家的报价就空着。 */
export function PriceComparison({ suppliers, rows }: { suppliers: Supplier[]; rows: ComparisonRow[] }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">No prices to compare.</p>;
  return (
    <div className="overflow-x-auto rounded-xl bg-white ring-1 ring-foreground/10" data-testid="price-comparison">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <thead className="border-b border-[#d5dee6] text-xs text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Size</th>
            {suppliers.map((supplier) => (
              <th key={supplier.id} className="px-3 py-2 font-medium">{supplier.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.size} className="border-b border-[#e6eef3] last:border-0" data-size={row.size}>
              <th className="px-3 py-2 font-medium text-[#1c3144]">{row.size}</th>
              {suppliers.map((supplier) => {
                const prices = row.cells.get(supplier.id) ?? [];
                return (
                  <td key={supplier.id} className="px-3 py-2 align-top text-[#1c3144]">
                    {prices.length === 0 ? <span className="text-muted-foreground">—</span> : cellText(prices)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
