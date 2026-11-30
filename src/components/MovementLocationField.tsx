import { useEffect, useMemo } from "react";

import { FormField } from "@/components/common";
import { OptionSelect } from "@/components/OptionSelect";
import { displayStoredText } from "@/lib/format";
import { formatQty } from "@/lib/inventory/inventory";
import type { MovementType } from "@/lib/inventory/types";
import { getUnit } from "@/lib/inventory/units";
import { useInventory } from "@/store/InventoryProvider";
import { useLocations } from "@/store/LocationProvider";

/** 出入库表单上的可选货位。出库只列出这个物料已经放过的格子。 */
export function MovementLocationField({
  id,
  type,
  materialId,
  value,
  onChange,
}: {
  id: string;
  type: MovementType;
  materialId: string;
  value: string;
  onChange: (code: string) => void;
}) {
  const { state } = useInventory();
  const { ready, locations, placements } = useLocations();
  const material = state.materials.find((item) => item.id === materialId);
  const unit = material ? getUnit(material.unit).label : "";

  const options = useMemo(() => {
    if (type === "issue") {
      return placements
        .filter((placement) => placement.materialId === materialId && placement.quantity > 0)
        .slice()
        .sort((a, b) => a.locationCode.localeCompare(b.locationCode))
        .map((placement) => ({
          value: placement.locationCode,
          label: `${displayStoredText(placement.locationCode)} · ${formatQty(placement.quantity)}${unit ? ` ${unit}` : ""} here`,
        }));
    }
    return locations
      .slice()
      .sort((a, b) => a.sort - b.sort || a.code.localeCompare(b.code))
      .map((location) => ({ value: location.code, label: displayStoredText(location.code) }));
  }, [locations, materialId, placements, type, unit]);

  useEffect(() => {
    if (!value) return;
    if (!options.some((option) => option.value === value)) onChange("");
  }, [onChange, options, value]);

  return (
    <FormField
      label="Location (optional)"
      htmlFor={id}
      hint={
        type === "issue"
          ? "Only cells that already hold this material. Leave it blank to change on hand only."
          : "You can record a cell. Leave it blank to change on hand only."
      }
    >
      <OptionSelect
        id={id}
        label="Location"
        value={value || "none"}
        onChange={(next) => onChange(next === "none" ? "" : next)}
        options={[
          { value: "none", label: ready ? "No location" : "Loading locations" },
          ...options,
        ]}
      />
    </FormField>
  );
}
