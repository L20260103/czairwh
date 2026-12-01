import { useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Boxes,
  ClipboardList,
  ExternalLink,
  LayoutDashboard,
  Map,
  Menu,
  ScrollText,
  Star,
  Store,
  Tags,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { useElementHeightVar } from "@/components/StickyToolbar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/sonner";
import { downloadFile, inventorySnapshotCsv, movementsCsv, reorderCsv } from "@/lib/csv";
import { countBalanceMismatches, getReorderSuggestions } from "@/lib/inventory/inventory";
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
        "inline-flex items-center gap-1 text-xs font-medium text-[#1f5f78] underline-offset-2 hover:underline",
        className,
      )}
    >
      Tradify
      <ExternalLink className="size-3" aria-hidden />
    </a>
  );
}

export function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#143044" />
      <path
        d="M9 22h9.5a6 6 0 0 0 0-12H9"
        fill="none"
        stroke="#d7e6f0"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path d="M9 16.5h8" fill="none" stroke="#d08a45" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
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
    <nav className="grid gap-1" aria-label="Main">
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
              "flex items-center gap-2 rounded-lg px-3 py-2 text-sm",
              active ? "bg-[#274864] text-white" : "text-[#d5e2ec] hover:bg-[#24384c]",
            )}
          >
            <Icon className="size-4" />
            <span>{item.label}</span>
            {item.href === "/reorder" && lowCount > 0 ? (
              <span className="ml-auto rounded-full bg-[#c4844a] px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                {lowCount}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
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
      <div className="grid min-h-dvh place-items-center bg-[#e8eef2] px-6">
        <div className="max-w-md text-center">
          <div className="mx-auto w-fit">
            <Logo />
          </div>
          <p className="mt-4 text-sm font-medium text-[#1c3144]">Loading shared stock…</p>
          <p className="mt-2 text-xs leading-5 text-[#6b4423]">Every device sees the same data</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="grid min-h-dvh place-items-center bg-[#e8eef2] px-6">
        <div className="max-w-md text-center">
          <div className="mx-auto w-fit">
            <Logo />
          </div>
          <p className="mt-4 text-sm font-medium text-[#1c3144]" role="alert">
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
    <div className="min-h-dvh bg-[#e8eef2]">
      <div className="lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-dvh flex-col bg-[#1c3144] text-[#e7eef5] lg:flex">
          <div className="flex items-center gap-3 px-4 py-5">
            <Logo />
            <div>
              <p className="text-sm font-semibold tracking-wide">Coolzone</p>
              <p className="text-[11px] text-[#b7c6d4]">Heating & Cooling</p>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
            <SideNav pathname={pathname} lowCount={lowCount} />
          </div>
        </aside>

        <div className="min-w-0">
          <header ref={headerRef} className="sticky top-0 z-30 border-b border-[#d5dee6] bg-[#f7fafc]/95 backdrop-blur">
            <div className="flex flex-wrap items-center gap-2 px-3 py-2.5 lg:px-8">
              <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                <SheetTrigger
                  render={
                    <Button variant="outline" size="icon" className="size-10 bg-white lg:hidden" aria-label="Open menu" />
                  }
                >
                  <Menu />
                </SheetTrigger>
                <SheetContent side="left" className="w-72 border-[#2d465c] bg-[#1c3144] text-[#e7eef5] sm:max-w-xs">
                  <SheetHeader>
                    <SheetTitle className="text-[#e7eef5]">Coolzone</SheetTitle>
                    <SheetDescription className="text-[#b7c6d4]">Warehouse stock</SheetDescription>
                  </SheetHeader>
                  <div className="px-3">
                    <SideNav pathname={pathname} lowCount={lowCount} onNavigate={() => setMenuOpen(false)} />
                  </div>
                </SheetContent>
              </Sheet>
              <div className="min-w-0 lg:hidden">
                <p className="truncate text-sm font-semibold text-[#1c3144]">Coolzone stock</p>
              </div>
              <p className="hidden text-sm text-muted-foreground lg:block">Melbourne HVAC warehouse</p>
              <div className="ml-auto flex items-center gap-3">
                <TradifyLink />
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="outline" className="h-10 bg-white px-3" />}>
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
                className="bg-[#9a3412] px-3 py-3 text-sm font-medium leading-6 text-white lg:px-8"
                role="alert"
              >
                {persistError}
              </div>
            ) : null}
            {mismatchCount > 0 ? (
              <div className="bg-[#fff8ee] px-3 py-2 text-xs leading-5 text-[#8a4b16] lg:px-8" role="status">
                {mismatchCount} movements have before and after quantities that do not match a replay. The screen and CSV use the replayed quantities.
              </div>
            ) : null}
          </header>
          <main className="min-w-0 px-3 py-5 pb-32 lg:px-8 lg:pb-10">
            {children}
          </main>
        </div>
      </div>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#d5dee6] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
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
                    active ? "text-[#1f5f78]" : "text-[#5d6e7c]",
                  )}
                >
                  <span className="relative">
                    <Icon className="size-5" />
                    {item.href === "/reorder" && lowCount > 0 ? (
                      <span className="absolute -top-1 -right-2 size-2 rounded-full bg-[#c4844a]" />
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
