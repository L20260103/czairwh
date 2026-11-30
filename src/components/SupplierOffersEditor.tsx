import { useState } from "react";

import { FormField } from "@/components/common";
import { OptionSelect } from "@/components/OptionSelect";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatAud } from "@/lib/format";
import { parsePrice } from "@/lib/inventory/catalog";
import { createId } from "@/lib/inventory/inventory";
import type { Supplier, SupplierOfferDraft } from "@/lib/inventory/types";

function blankOffer(): SupplierOfferDraft {
  return { key: createId(), supplierId: "", supplierCode: "", supplierProductName: "", price: "", notes: "" };
}

/** 某物料的供应商报价。货号可以重复，靠Supplier product name区分。价格最低的行会标出来。 */
export function SupplierOffersEditor({
  offers,
  suppliers,
  onChange,
}: {
  offers: SupplierOfferDraft[];
  suppliers: Supplier[];
  onChange: (offers: SupplierOfferDraft[]) => void;
}) {
  const [draft, setDraft] = useState<SupplierOfferDraft>(() => blankOffer());
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const priced = offers.flatMap((offer) => {
    const parsed = parsePrice(offer.price);
    return parsed.ok ? [{ key: offer.key, price: parsed.value }] : [];
  });
  const lowest = priced.length > 0 ? Math.min(...priced.map((offer) => offer.price)) : null;

  function commitDraft() {
    if (!draft.supplierId) {
      setError("Choose a supplier for the price.");
      return;
    }
    if (!draft.supplierProductName.trim()) {
      setError("Enter their product name.");
      return;
    }
    const price = parsePrice(draft.price);
    if (!price.ok) {
      setError(price.error);
      return;
    }
    const next = editingKey ? offers.map((offer) => (offer.key === editingKey ? { ...draft, key: editingKey, id: offer.id } : offer)) : [...offers, draft];
    onChange(next);
    setDraft(blankOffer());
    setEditingKey(null);
    setError(null);
  }

  return (
    <div className="grid gap-3 rounded-lg border border-[#d5dee6] p-3">
      <div>
        <p className="text-sm font-semibold text-[#1c3144]">Supplier prices</p>
        <p className="text-xs leading-5 text-muted-foreground">
          One material can have a different code, name, and ex-GST price at each supplier. A supplier can repeat a code. Prices are in Australian dollars.
        </p>
      </div>
      {offers.length === 0 ? <p className="text-sm text-muted-foreground">No prices yet.</p> : null}
      <ul className="grid gap-2">
        {offers.map((offer) => {
          const supplier = suppliers.find((item) => item.id === offer.supplierId);
          const parsed = parsePrice(offer.price);
          const cheapest = parsed.ok && parsed.value === lowest;
          return (
            <li
              key={offer.key}
              className={cheapest ? "rounded-lg bg-[#f3faf6] px-3 py-2 ring-1 ring-[#c9e0d4]" : "rounded-lg bg-[#f7fafc] px-3 py-2"}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">
                    {supplier?.name ?? "No supplier selected"}
                    {offer.supplierCode ? ` · ${offer.supplierCode}` : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">{offer.supplierProductName || "No product name"}</p>
                </div>
                <div className="text-right">
                  {cheapest ? (
                    <Badge variant="outline" className="mb-1 border-[#c9e0d4] bg-white text-[#1f7a4d]">
                      Lowest
                    </Badge>
                  ) : null}
                  <p className="text-sm font-semibold tabular-nums">{parsed.ok ? formatAud(parsed.value) : offer.price || "—"}</p>
                  <p className="text-[11px] text-muted-foreground">ex GST</p>
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-8 bg-white"
                  onClick={() => {
                    setDraft(offer);
                    setEditingKey(offer.key);
                    setError(null);
                  }}
                >
                  Edit
                </Button>
                <Button type="button" variant="outline" className="h-8 bg-white" onClick={() => onChange(offers.filter((item) => item.key !== offer.key))}>
                  Remove
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {suppliers.length === 0 ? (
        <p className="text-xs leading-5 text-[#8a4b16]">Add a supplier on the Suppliers page before adding a price.</p>
      ) : (
        <div className="grid gap-3">
          <FormField label="Supplier" htmlFor="offer-supplier">
            <OptionSelect
              id="offer-supplier"
              label="Price supplier"
              value={draft.supplierId || "none"}
              onChange={(value) => setDraft({ ...draft, supplierId: value === "none" ? "" : value })}
              options={[{ value: "none", label: "Select supplier" }, ...suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))]}
            />
          </FormField>
          <FormField label="Their code" htmlFor="offer-code" hint="Can be repeated. The same code can mean two different products.">
            <Input
              id="offer-code"
              value={draft.supplierCode}
              onChange={(event) => setDraft({ ...draft, supplierCode: event.target.value })}
              placeholder="e.g. CRBB450/500"
              className="h-11"
            />
          </FormField>
          <FormField label="Their product name" htmlFor="offer-name" hint="Use the name in the supplier catalogue. It does not have to match ours.">
            <Input
              id="offer-name"
              value={draft.supplierProductName}
              onChange={(event) => setDraft({ ...draft, supplierProductName: event.target.value })}
              className="h-11"
            />
          </FormField>
          <FormField label="Price (ex GST, AUD)" htmlFor="offer-price">
            <Input
              id="offer-price"
              inputMode="decimal"
              value={draft.price}
              onChange={(event) => setDraft({ ...draft, price: event.target.value })}
              placeholder="e.g. 12.50"
              className="h-11 tabular-nums"
            />
          </FormField>
          {error ? <p className="text-xs text-destructive">{error}</p> : null}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="bg-white" onClick={commitDraft}>
              {editingKey ? "Update price" : "Add price"}
            </Button>
            {editingKey ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setDraft(blankOffer());
                  setEditingKey(null);
                  setError(null);
                }}
              >
                Cancel edit
              </Button>
            ) : null}
          </div>
          <p className="text-[11px] text-muted-foreground">
            Offers are saved with the material. The Products page shows the English name when one is set.
          </p>
        </div>
      )}
    </div>
  );
}
