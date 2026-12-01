import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { materialName } from "@/lib/format";
import type { ScanMatch } from "@/lib/inventory/scan";

/** 给扫码枪用。枪把字符打进来，最后送一个回车。 */
export function ScanField({
  onScan,
  matches,
  message,
  onPick,
  onDismiss,
  autoFocus = false,
}: {
  onScan: (code: string) => void;
  matches: ScanMatch[];
  message: string | null;
  onPick: (materialId: string) => void;
  onDismiss: () => void;
  autoFocus?: boolean;
}) {
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  function submit() {
    const code = value.trim();
    setValue("");
    if (code) onScan(code);
    inputRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    submit();
  }

  return (
    <div className="grid gap-2" data-testid="scan-field">
      <label className="text-xs font-medium text-muted-foreground" htmlFor="scan-code">
        Scan
      </label>
      <input
        id="scan-code"
        ref={inputRef}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Scan CZ code, SKU, or supplier code"
        aria-label="Scan a barcode"
        autoComplete="off"
        autoCapitalize="characters"
        enterKeyHint="done"
        className="h-14 w-full rounded-lg border border-[#d5dee6] bg-white px-3 text-lg text-[#1c3144] outline-none focus:border-[#1f5f78]"
      />
      {message ? (
        <p className="text-sm text-[#8a4b16]" role="status" data-testid="scan-message">
          {message}
        </p>
      ) : null}
      {matches.length > 1 ? (
        <ul className="grid gap-1" data-testid="scan-matches">
          {matches.map((match) => (
            <li key={match.material.id}>
              <button
                type="button"
                className="w-full rounded-lg bg-white px-3 py-3 text-left ring-1 ring-[#d5dee6]"
                onClick={() => onPick(match.material.id)}
              >
                <span className="block text-sm font-medium text-[#1c3144]">{materialName(match.material)}</span>
                <span className="block text-xs text-muted-foreground">
                  {match.material.czCode} · {match.material.sku}
                </span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="h-10 px-1 text-sm text-[#1f5f78]" onClick={onDismiss}>
              Clear
            </button>
          </li>
        </ul>
      ) : null}
    </div>
  );
}
