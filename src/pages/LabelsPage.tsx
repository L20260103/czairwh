import { useEffect, useMemo, useRef, useState } from "react";
import JsBarcode from "jsbarcode";

import { Button } from "@/components/ui/button";
import { materialName } from "@/lib/format";
import type { Material } from "@/lib/inventory/types";
import { Link } from "@/lib/router";
import { useInventory } from "@/store/InventoryProvider";

const STORAGE_KEY = "cz-label-print";

type Layout = "label" | "a4";

function readRequest(): { ids: string[]; layout: Layout } {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as { ids?: unknown; layout?: unknown }) : {};
    const ids = Array.isArray(parsed.ids) ? parsed.ids.filter((id): id is string => typeof id === "string") : [];
    return { ids, layout: parsed.layout === "a4" ? "a4" : "label" };
  } catch {
    return { ids: [], layout: "label" };
  }
}

function Barcode({ value }: { value: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!ref.current || !value) return;
    JsBarcode(ref.current, value, { format: "CODE128", displayValue: false, margin: 0, height: 36, width: 1.2 });
  }, [value]);
  return <svg ref={ref} className="h-9 w-full" role="img" aria-label={value} />;
}

function LabelCard({ material }: { material: Material }) {
  return (
    <article className="label box-border flex h-[25mm] w-[50mm] flex-col justify-between overflow-hidden border border-black bg-white p-1 text-black">
      <Barcode value={material.czCode} />
      <p className="truncate text-[9px] leading-3 font-medium">{materialName(material)}</p>
      <p className="flex justify-between gap-1 text-[8px] leading-3">
        <span>{material.czCode}</span>
        <span className="truncate">{material.sku}</span>
      </p>
    </article>
  );
}

/** 条码标签。50×25 mm 一页一张，或排在 A4 上。 */
export function LabelsPage() {
  const { state } = useInventory();
  const [request, setRequest] = useState(readRequest);
  const materials = useMemo(() => {
    const byId = new Map(state.materials.map((material) => [material.id, material]));
    return request.ids.map((id) => byId.get(id)).filter((material): material is Material => !!material && !!material.czCode);
  }, [request.ids, state.materials]);

  function choose(layout: Layout) {
    const next = { ...request, layout };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setRequest(next);
  }

  return (
    <div>
      <style>{`
        @media print {
          aside, header, nav, .no-print { display: none !important; }
          main { padding: 0 !important; background: white !important; }
          @page { size: ${request.layout === "a4" ? "A4" : "50mm 25mm"}; margin: ${request.layout === "a4" ? "8mm" : "1mm"}; }
        }
      `}</style>
      <div className="no-print mb-4 flex flex-wrap items-center gap-2">
        <Link href="/materials" className="text-sm text-[#1f5f78]">Back to Products</Link>
        <Button type="button" variant={request.layout === "label" ? "default" : "outline"} className="h-10" onClick={() => choose("label")}>
          50 × 25 mm
        </Button>
        <Button type="button" variant={request.layout === "a4" ? "default" : "outline"} className="h-10 bg-white" onClick={() => choose("a4")}>
          A4 sheet
        </Button>
        <Button type="button" className="h-10" onClick={() => window.print()} disabled={materials.length === 0}>
          Print {materials.length}
        </Button>
      </div>
      {materials.length === 0 ? <p className="text-sm text-muted-foreground">No labels to print.</p> : null}
      <div className={request.layout === "a4" ? "grid grid-cols-3 gap-2" : "grid gap-2"}>
        {materials.map((material) => (
          <LabelCard key={material.id} material={material} />
        ))}
      </div>
    </div>
  );
}

export function queueLabels(ids: string[], layout: Layout = "label"): void {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ids, layout }));
}
