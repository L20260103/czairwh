import { useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Boxes,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  Map,
  Menu,
  ScanLine,
  ScrollText,
  Star,
  Store,
  Tags,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import logoFull from "@/assets/czair-logo.png";
import logoMark from "@/assets/czair-mark.png";
import { useElementHeightVar } from "@/components/StickyToolbar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/sonner";
import { downloadFile, inventorySnapshotCsv, movementsCsv, reorderCsv } from "@/lib/csv";
import { displayStoredText } from "@/lib/format";
import { countBalanceMismatches, getReorderSuggestions } from "@/lib/inventory/inventory";
import { resolveScan } from "@/lib/inventory/scan";
import { Link, usePathname } from "@/lib/router";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/common", label: "Common", icon: Star },
  { href: "/inventory", label: "Inventory", icon: Warehouse },
  { href: "/map", label: "Warehouse map", icon: Map },
  { href: "/move", label: "Stock", icon: ArrowLeftRight },
  { href: "/history", label: "History", icon: ScrollText },
  { href: "/reorder", label: "Reorder", icon: ClipboardList },
  { href: "/materials", label: "Products", icon: Boxes },
  { href: "/suppliers", label: "Suppliers", icon: Store },
  { href: "/categories", label: "Categories", icon: Tags },
  { href: "/employees", label: "Employees", icon: Users },
];

/** 手机底部：总览、常用、库存、出入库、流水、待补货。其余在侧栏和菜单里。 */
const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) =>
  ["/common", "/", "/inventory", "/move", "/history", "/reorder"].includes(item.href),
);

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function TradifyLink({ className }: { className?: string }) {
  return (
    <a
      href="https://go.tradifyhq.com/"
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap text-[#12609e] underline-offset-2 hover:underline",
        className,
      )}
    >
      Tradify
      <ExternalLink className="size-3" aria-hidden />
    </a>
  );
}

export function Logo({ compact = false, className }: { compact?: boolean; className?: string }) {
  if (compact) {
    return <img src={logoMark} alt="" className={cn("size-9 shrink-0 object-contain", className)} />;
  }
  return (
    <img
      src={logoFull}
      alt="Coolzone Heating & Cooling"
      className={cn("h-11 w-auto max-w-full object-contain object-left", className)}
    />
  );
}

function SideNav({
  pathname,
  lowCount,
  onNavigate,
}: {
  pathname: string;
  lowCount: number;
  onNavigate?: () => void;
}) {
  return (
    <nav className="grid gap-0.5" aria-label="Main">
      {NAV_ITEMS.map((item) => {
        const active = isActive(pathname, item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
            className={cn(
              "relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium",
              active ? "bg-[#e7f4fb] text-[#12609e]" : "text-[#3d4d5c] hover:bg-[#f4f8fb]",
            )}
          >
            {active ? <span className="absolute top-1/2 left-1.5 h-4 w-[3px] -translate-y-1/2 rounded-full bg-[#2a93d0]" /> : null}
            <Icon className={cn("size-4", active && "ml-1")} strokeWidth={1.75} />
            <span>{item.label}</span>
            {item.href === "/reorder" && lowCount > 0 ? (
              <span className="ml-auto rounded-full bg-[#d9342b] px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                {lowCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

function openInventorySearch(query: string) {
  const q = query.trim();
  const next = q ? `#/inventory?q=${encodeURIComponent(q)}` : "#/inventory";
  if (window.location.hash === next) {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
    return;
  }
  window.location.hash = next;
}

function HeaderSearch() {
  const { state } = useInventory();
  const [value, setValue] = useState("");

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const matches = resolveScan(value, state.materials, state.supplierProducts);
    openInventorySearch(matches.length === 1 ? matches[0].material.sku : value);
    setValue("");
  }

  return (
    <form className="relative min-w-0" role="search" onSubmit={onSubmit}>
      <ScanLine className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#7b8b98]" aria-hidden />
      <Input
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Search SKU, name or scan barcode"
        aria-label="Search SKU, name or scan barcode"
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        className="h-10 rounded-full border-transparent bg-[#f2f4f6] pr-3 pl-9 text-sm shadow-none md:text-sm focus-visible:border-[#2a93d0] focus-visible:bg-white"
      />
    </form>
  );
}

type ExportKind = "inventory" | "movements" | "reorder";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { ready, loadError, state, persistError, reload } = useInventory();
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useElementHeightVar("--app-header-offset");
  const lowCount = getReorderSuggestions(state).length;
  const mismatchCount = ready ? countBalanceMismatches(state) : 0;
  const operator = state.lastOperator ? displayStoredText(state.lastOperator) : "";

  function exportCsv(kind: ExportKind) {
    const file =
      kind === "inventory"
        ? { name: "coolzone-inventory-snapshot.csv", body: inventorySnapshotCsv(state) }
        : kind === "movements"
          ? { name: "coolzone-movements.csv", body: movementsCsv(state) }
          : { name: "coolzone-reorder-suggestions.csv", body: reorderCsv(state) };
    // 加 BOM，Excel 打开中文不乱码。
    downloadFile(file.name, `\uFEFF${file.body}`, "text/csv;charset=utf-8");
    toast.success(`Downloaded ${file.name}`);
  }

  if (!ready) {
    return (
      <div className="grid min-h-dvh place-items-center px-6">
        <div className="max-w-md text-center">
          <div className="mx-auto w-fit">
            <Logo />
          </div>
          <p className="mt-4 text-sm font-medium text-[#2b2b2b]">Loading shared stock…</p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">Every device sees the same data</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="grid min-h-dvh place-items-center px-6">
        <div className="max-w-md text-center">
          <div className="mx-auto w-fit">
            <Logo />
          </div>
          <p className="mt-4 text-sm font-medium text-[#2b2b2b]" role="alert">
            {loadError}
          </p>
          <Button className="mt-4" onClick={() => reload()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh p-[var(--app-frame-inset)]">
      <div className="grid min-h-[calc(100dvh-2*var(--app-frame-inset))] rounded-[24px] bg-white shadow-[0_24px_60px_-32px_rgba(18,96,158,0.45)] lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside
          className="sticky hidden h-[calc(100dvh-2*var(--app-frame-inset))] flex-col rounded-l-[24px] border-r border-[#e8f0f6] bg-white lg:flex"
          style={{ top: "var(--app-frame-inset)" }}
        >
          <div className="px-4 pt-5 pb-4">
            <Logo />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
            <SideNav pathname={pathname} lowCount={lowCount} />
          </div>
        </aside>

        <div className="min-w-0 rounded-[24px] lg:rounded-r-[24px] lg:rounded-l-none">
          <header
            ref={headerRef}
            className="sticky z-30 rounded-t-[24px] border-b border-[#eef3f7] bg-white/95 backdrop-blur-md lg:rounded-tr-[24px] lg:rounded-tl-none"
            style={{ top: "var(--app-frame-inset)" }}
          >
            <div className="flex flex-wrap items-center gap-2 px-3 py-3 lg:flex-nowrap lg:px-6">
              <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                <SheetTrigger
                  render={
                    <Button variant="outline" size="icon" className="size-10 rounded-xl bg-white lg:hidden" aria-label="Open menu" />
                  }
                >
                  <Menu />
                </SheetTrigger>
                <SheetContent side="left" className="w-72 border-[#e7eef3] bg-white text-[#2b2b2b] sm:max-w-xs">
                  <SheetHeader className="pr-10">
                    <Logo />
                    <SheetTitle className="sr-only">Coolzone</SheetTitle>
                    <SheetDescription className="sr-only">Warehouse stock</SheetDescription>
                  </SheetHeader>
                  <div className="px-3">
                    <SideNav pathname={pathname} lowCount={lowCount} onNavigate={() => setMenuOpen(false)} />
                  </div>
                </SheetContent>
              </Sheet>
              <Logo compact className="lg:hidden" />
              <div className="order-last min-w-0 basis-full lg:order-none lg:flex-1 lg:basis-auto">
                <HeaderSearch />
              </div>
              <div className="ml-auto flex items-center gap-2 sm:gap-3 lg:ml-0">
                {operator ? (
                  <p className="hidden max-w-40 truncate text-sm text-[#52616c] md:block" title={operator}>
                    {operator}
                  </p>
                ) : null}
                <TradifyLink />
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="outline" className="h-10 rounded-xl bg-white px-3" />}>
                    Export CSV
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem onClick={() => exportCsv("inventory")}>Inventory snapshot</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => exportCsv("movements")}>All history</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => exportCsv("reorder")}>Reorder suggestions</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
            {persistError ? (
              <div
                data-testid="persist-warning"
                className="bg-[#d9342b] px-3 py-3 text-sm font-medium leading-6 text-white lg:px-6"
                role="alert"
              >
                {persistError}
              </div>
            ) : null}
            {mismatchCount > 0 ? (
              <div className="bg-[#fdecea] px-3 py-2 text-xs leading-5 text-[#9f221c] lg:px-6" role="status">
                {mismatchCount} movements have before and after quantities that do not match a replay. The screen and CSV use the replayed quantities.
              </div>
            ) : null}
          </header>
          <main className="min-w-0 px-3 py-5 pb-32 lg:px-8 lg:pb-10">{children}</main>
        </div>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#e6eef3] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_-18px_rgba(18,96,158,0.45)] backdrop-blur lg:hidden"
        aria-label="Mobile"
      >
        <ul className="grid grid-cols-6">
          {MOBILE_NAV_ITEMS.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-16 flex-col items-center justify-center gap-0.5 px-0.5 text-center text-[10px] leading-tight sm:text-[11px]",
                    active ? "font-medium text-[#12609e]" : "text-[#5c6d7a]",
                  )}
                >
                  <span className={cn("relative grid size-7 place-items-center rounded-xl", active && "bg-[#e7f4fb]")}>
                    <Icon className="size-4" strokeWidth={1.75} />
                    {item.href === "/reorder" && lowCount > 0 ? (
                      <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-[#d9342b]" />
                    ) : null}
                  </span>
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <Toaster theme="light" position="top-center" />
    </div>
  );
}
