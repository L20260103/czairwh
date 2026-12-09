const SUPPLIER_COLORS = ["#0071e3", "#0d7a32", "#8a5a00", "#6b4c9a", "#0e7490"];

/** Named people keep one colour. Everyone else is hashed into a dark, distinct set. */
const PERSON_COLORS: Record<string, string> = {
  "jack li": "#0b3a67",
  "lawrence lao": "#6b2d5b",
  ping: "#0f6e56",
};

const PERSON_PALETTE = ["#7c2d12", "#1e3a8a", "#3f6212", "#9f1239", "#155e75", "#4c1d95", "#9a3412", "#1e40af"];

export function tidyName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

function nameParts(name: string): string[] {
  return tidyName(name).replace(/[^A-Za-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
}

/** Supplier mark used on Orders Sent. One word keeps two letters. Ideal Vent Supply is IS. */
export function supplierInitials(name: string): string {
  const parts = nameParts(name);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Who ordered it. One word keeps one letter. Ping is P. */
export function personInitials(name: string): string {
  const parts = nameParts(name);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function supplierColor(name: string): string {
  const label = tidyName(name);
  const index = [...label].reduce((sum, char) => sum + char.charCodeAt(0), 0) % SUPPLIER_COLORS.length;
  return SUPPLIER_COLORS[index];
}

export function personColor(name: string): string {
  const key = tidyName(name).toLowerCase();
  const named = PERSON_COLORS[key];
  if (named) return named;
  let hash = 0;
  for (const char of key) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return PERSON_PALETTE[hash % PERSON_PALETTE.length];
}

/** The corner badge repeats the tile when the tile is already the orderer. */
export function showOrdererBadge(supplier: string, orderedBy: string): boolean {
  return Boolean(tidyName(supplier) && tidyName(orderedBy));
}

export function receiptAvatar(supplier: string, orderedBy: string): { name: string; initials: string } | null {
  const supplierName = tidyName(supplier);
  if (supplierName) return { name: supplierName, initials: supplierInitials(supplierName) };
  const person = tidyName(orderedBy);
  if (person) return { name: person, initials: personInitials(person) };
  return null;
}
