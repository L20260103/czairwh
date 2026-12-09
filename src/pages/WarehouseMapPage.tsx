import { useEffect, useMemo, useRef, useState } from "react";

import { BaySheet } from "@/components/BaySheet";
import { CellDetailSheet } from "@/components/CellDetailSheet";
import { EmptyState, PageHeader } from "@/components/common";
import { ScanSearchField } from "@/components/ScanSearchField";
import { StickyToolbar } from "@/components/StickyToolbar";
import { Button } from "@/components/ui/button";
import { WarehouseFloorPlan } from "@/components/WarehouseFloorPlan";
import { supplierCodesByMaterial, supplierNamesByMaterial } from "@/lib/inventory/catalog";
import { isPipeAreaCode, materialMatchesQuery } from "@/lib/inventory/locations";
import { specSearchText } from "@/lib/inventory/specs";
import { replaceSearchParams, useSearchParams } from "@/lib/router";
import { useInventory } from "@/store/InventoryProvider";
import { useLocations } from "@/store/LocationProvider";

function useIsDesktop() {
  const [desktop, setDesktop] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true,
  );
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setDesktop(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return desktop;
}

function locationCount(count: number): string {
  return `${count} ${count === 1 ? "location" : "locations"}`;
}

/** 仓库地图（#/map）。搜索串 q 标出物料，loc 打开对应货架。 */
export function WarehouseMapPage() {
  const params = useSearchParams();
  const queryParam = params.get("q") ?? "";
  const loc = params.get("loc") ?? "";
  const { state } = useInventory();
  const { ready, error, locations, placements, reload } = useLocations();
  const desktop = useIsDesktop();
  const [searchInput, setSearchInput] = useState(queryParam);
  const [openBay, setOpenBay] = useState<string | null>(null);
  const [pipeOpen, setPipeOpen] = useState(false);
  const writtenQuery = useRef<string | null>(null);
  const seenLoc = useRef<string | null>(null);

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
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!loc) {
      seenLoc.current = null;
      return;
    }
    if (seenLoc.current === loc) return;
    const found = locations.find((location) => location.code === loc);
    if (!found) return;
    seenLoc.current = loc;
    if (isPipeAreaCode(found.code)) {
      setOpenBay(null);
      setPipeOpen(true);
      return;
    }
    setPipeOpen(false);
    setOpenBay(found.bay);
  }, [loc, locations]);

  useEffect(() => {
    if (!openBay) return;
    document.querySelector(`[data-bay="${openBay}"]`)?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [openBay]);

  const supplierCodes = useMemo(() => supplierCodesByMaterial(state.supplierProducts), [state.supplierProducts]);
  const supplierNames = useMemo(
    () => supplierNamesByMaterial(state.supplierProducts, state.suppliers),
    [state.supplierProducts, state.suppliers],
  );
  const highlighted = useMemo(() => {
    const needle = queryParam.trim();
    if (!needle) return null;
    const ids = new Set(
      state.materials
        .filter((material) =>
          materialMatchesQuery(
            material,
            needle,
            [supplierCodes.get(material.id), supplierNames.get(material.id)].filter(Boolean).join(" "),
            specSearchText(material.specs),
          ),
        )
        .map((material) => material.id),
    );
    const codes = new Set<string>();
    for (const placement of placements) {
      if (ids.has(placement.materialId)) codes.add(placement.locationCode);
    }
    return codes;
  }, [placements, queryParam, state.materials, supplierCodes, supplierNames]);

  function closeBay() {
    setOpenBay(null);
    replaceSearchParams((nextParams) => nextParams.delete("loc"));
  }

  function openPipe() {
    setOpenBay(null);
    setPipeOpen(true);
  }

  function closePipe() {
    setPipeOpen(false);
    if (isPipeAreaCode(loc)) replaceSearchParams((nextParams) => nextParams.delete("loc"));
  }

  const pipe = locations.find((location) => isPipeAreaCode(location.code));

  return (
    <div data-testid="warehouse-map" data-location-count={ready ? locations.length : undefined}>
      <PageHeader title="Warehouse map" />
      <StickyToolbar>
        <ScanSearchField
          value={searchInput}
          onChange={setSearchInput}
          materials={state.materials}
          offers={state.supplierProducts}
          onScan={(material) => setSearchInput(material.sku)}
          ariaLabel="Scan or search the warehouse map"
          testId="warehouse-search"
        />
        {queryParam.trim() ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {highlighted && highlighted.size > 0 ? `${locationCount(highlighted.size)} on the plan` : "No location holds this item"}
          </p>
        ) : null}
      </StickyToolbar>

      {!ready ? <p className="text-sm text-muted-foreground">Loading locations…</p> : null}
      {ready && error && locations.length === 0 ? (
        <EmptyState title="Could not load the warehouse map">
          <p>{error}</p>
          <Button type="button" variant="outline" className="mt-3 h-10 bg-white" onClick={() => reload()}>
            Try again
          </Button>
        </EmptyState>
      ) : null}
      {ready && locations.length > 0 ? (
        <>
          <p className="mb-2 text-sm text-[#1c3144]" data-testid="warehouse-location-count">
            {locationCount(locations.length)}
          </p>
          <WarehouseFloorPlan
            locations={locations}
            placements={placements}
            highlighted={highlighted}
            activeCode={loc || null}
            onOpenBay={(bay) => {
              setPipeOpen(false);
              setOpenBay(bay);
            }}
            onOpenPipe={openPipe}
          />
        </>
      ) : null}

      {openBay ? (
        <BaySheet
          key={openBay}
          bay={openBay}
          locations={locations}
          placements={placements}
          highlighted={highlighted}
          activeCode={loc || null}
          desktop={desktop}
          onClose={closeBay}
        />
      ) : null}
      {pipeOpen && pipe ? (
        <CellDetailSheet
          key={pipe.code}
          cell={pipe}
          items={placements.filter((item) => item.locationCode === pipe.code)}
          desktop={desktop}
          onClose={closePipe}
        />
      ) : null}
    </div>
  );
}
