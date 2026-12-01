import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { Input } from "@/components/ui/input";
import { materialName } from "@/lib/format";
import { resolveScan } from "@/lib/inventory/scan";
import type { Material, SupplierProduct } from "@/lib/inventory/types";
import { cn } from "@/lib/utils";

export const SCAN_SEARCH_PLACEHOLDER = "Scan or search SKU, name, supplier code, specs";

/**
 * One box for typing and for a keyboard-wedge scanner.
 * Typing updates the search. Enter resolves an exact SKU or supplier code.
 */
export function ScanSearchField({
  id,
  value,
  onChange,
  materials,
  offers,
  onScan,
  autoFocus = false,
  clearOnScan = false,
  placeholder = SCAN_SEARCH_PLACEHOLDER,
  ariaLabel = "Scan or search",
  className,
  inputClassName,
  testId,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  materials: Material[];
  offers: SupplierProduct[];
  /** Exact SKU, or a supplier code that matches one material, or a pick from several. */
  onScan: (material: Material) => void;
  autoFocus?: boolean;
  /** Clear the box after a scan so the next wedge scan does not append. */
  clearOnScan?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
  testId?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [options, setOptions] = useState<Material[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const lastKeyAt = useRef(0);
  const rapid = useRef(false);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  function accept(material: Material) {
    onScan(material);
    setOptions([]);
    setMessage(null);
    if (clearOnScan) onChange("");
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      if (!clearOnScan) inputRef.current?.select();
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const now = performance.now();
    if (event.key.length === 1) {
      rapid.current = now - lastKeyAt.current < 80;
      lastKeyAt.current = now;
      return;
    }
    if (event.key !== "Enter") return;
    event.preventDefault();
    const wasRapid = rapid.current;
    rapid.current = false;
    const matches = resolveScan(value, materials, offers);
    if (matches.length === 1) {
      window.dispatchEvent(new CustomEvent("cz-scan-result", { detail: "ok" }));
      accept(matches[0].material);
      return;
    }
    if (matches.length > 1) {
      window.dispatchEvent(new CustomEvent("cz-scan-result", { detail: "bad" }));
      setOptions(matches.map((match) => match.material));
      setMessage("Several materials use that code. Choose one.");
      return;
    }
    setOptions([]);
    setMessage(wasRapid ? `No material for ${value.trim()}.` : null);
    if (wasRapid) window.dispatchEvent(new CustomEvent("cz-scan-result", { detail: "bad" }));
  }

  return (
    <div className={cn("grid min-w-0 gap-2", className)} data-testid={testId ?? "scan-search"} data-scan-field="">
      <Input
        id={id}
        ref={inputRef}
        data-scan-field=""
        value={value}
        onChange={(event) => {
          setOptions([]);
          setMessage(null);
          onChange(event.target.value);
        }}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        className={cn("h-11 w-full min-w-0 bg-white text-base md:text-base", inputClassName)}
      />
      {message ? (
        <p className="text-sm text-[#8a4b16]" role="status">
          {message}
        </p>
      ) : null}
      {options.length > 1 ? (
        <ul className="grid gap-1" aria-label="Matching materials">
          {options.map((material) => (
            <li key={material.id}>
              <button
                type="button"
                className="w-full rounded-lg bg-white px-3 py-3 text-left ring-1 ring-[#d5dee6]"
                onClick={() => accept(material)}
              >
                <span className="block text-sm font-medium text-[#1c3144]">{materialName(material)}</span>
                <span className="block text-xs text-muted-foreground">{material.sku}</span>
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              className="h-10 px-1 text-sm text-[#1f5f78]"
              onClick={() => {
                setOptions([]);
                setMessage(null);
              }}
            >
              Clear
            </button>
          </li>
        </ul>
      ) : null}
    </div>
  );
}
