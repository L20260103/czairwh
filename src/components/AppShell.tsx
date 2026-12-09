import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  Boxes,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Search,
  ClipboardList,
  Mail,
  Wrench,
  PackagePlus,
  ExternalLink,
  LayoutDashboard,
  LifeBuoy,
  MapPin,
  Menu,
  MoreHorizontal,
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
import { SCAN_SEARCH_PLACEHOLDER, ScanSearchField } from "@/components/ScanSearchField";
import { CommonStar } from "@/components/CommonStar";
import { PullToRefresh } from "@/components/PullToRefresh";
import { ScanCapture } from "@/components/ScanCapture";
import { useElementHeightVar } from "@/components/StickyToolbar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/sonner";
import { downloadFile, inventorySnapshotCsv, movementsCsv, reorderCsv } from "@/lib/csv";
import { countBalanceMismatches } from "@/lib/inventory/inventory";
import { resolveScan } from "@/lib/inventory/scan";
import { cameraScanSupported, configureNativeScanner, listenForHardwareScan, nativeScannerStatus, scannerIsNative, startNativeScan } from "@/lib/scanner";
import { loadScannerSettings } from "@/lib/scannerProfiles";
import { goBack, Link, replaceHash, usePathname, useSearchParams } from "@/lib/router";
import { cn } from "@/lib/utils";
import { useInventory } from "@/store/InventoryProvider";
import { useLocations } from "@/store/LocationProvider";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Workspace",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard },
      { href: "/common", label: "Common", icon: Star },
    ],
  },
  {
    label: "Warehouse",
    items: [
      { href: "/inventory", label: "Inventory", icon: Warehouse },
      { href: "/map", label: "Warehouse map", icon: MapPin },
      { href: "/move", label: "Stock", icon: ArrowLeftRight },
      { href: "/history", label: "History", icon: ScrollText },
      { href: "/reorder", label: "Reorder", icon: ClipboardList },
      { href: "/low-stock", label: "Low stock", icon: PackagePlus },
    ],
  },
  {
    label: "Catalogue",
    items: [
      { href: "/materials", label: "Products", icon: Boxes },
      { href: "/suppliers", label: "Suppliers", icon: Store },
      { href: "/categories", label: "Categories", icon: Tags },
    ],
  },
  {
    label: "People",
    items: [
      { href: "/employees", label: "Employees", icon: Users },
      { href: "/scanner", label: "Scanner", icon: ScanLine },
      { href: "/orders", label: "Orders", icon: Mail },
      { href: "/services", label: "Services", icon: LifeBuoy },
      { href: "/tools", label: "Tools", icon: Wrench },
    ],
  },
];

const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

/** Phone tabs. Everything else is behind More. */
const PHONE_TABS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/common", label: "Common", icon: Star },
  { href: "/move", label: "Stock", icon: ArrowLeftRight },
  { href: "/materials", label: "Products", icon: Boxes },
];

const MORE_ITEMS = NAV_ITEMS.filter((item) => !PHONE_TABS.some((tab) => tab.href === item.href));

const PAGE_TITLES: Record<string, string> = {
  "/": "Dashboard",
  "/common": "Common",
  "/inventory": "Inventory",
  "/map": "Warehouse map",
  "/move": "Stock",
  "/history": "History",
  "/reorder": "Reorder",
  "/low-stock": "Low stock",
  "/materials": "Products",
  "/labels": "Labels",
  "/suppliers": "Suppliers",
  "/categories": "Categories",
  "/employees": "Employees",
  "/scanner": "Scanner",
  "/orders": "Orders",
  "/services": "Services",
  "/tools": "Tools",
};

function pageTitle(pathname: string, type: string | null): string {
  if (pathname === "/move") {
    if (type === "issue") return "Issue";
    if (type === "return") return "Return";
    if (type === "receipt") return "Receipt";
    return "Stock";
  }
  if (pathname.startsWith("/suppliers/")) return "Supplier";
  const match = Object.keys(PAGE_TITLES)
    .filter((href) => href !== "/")
    .sort((a, b) => b.length - a.length)
    .find((href) => pathname === href || pathname.startsWith(`${href}/`));
  return match ? PAGE_TITLES[match] : "Dashboard";
}

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

const LIST_ROUTES = new Set(["/", "/common", "/inventory", "/materials", "/history", "/low-stock", "/reorder", "/map", "/suppliers", "/categories", "/employees", "/labels", "/orders", "/receipts", "/services", "/tools"]);

function focusPageSearch() {
  const field = document.querySelector(
    "main input[aria-label*='Search' i], main input[aria-label*='Scan' i], main input[type='search']",
  );
  if (!(field instanceof HTMLInputElement)) return;
  field.scrollIntoView({ block: "center", behavior: "smooth" });
  field.focus();
}

function TradifyLink({ className }: { className?: string }) {
  return (
    <a
      href="https://go.tradifyhq.com/"
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center gap-1 text-[13px] font-medium whitespace-nowrap text-[#0071e3] underline-offset-2 hover:underline",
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
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="mt-3 mb-1 px-2.5 text-[11px] font-semibold tracking-[0.06em] text-[#86868b] uppercase first:mt-0">{group.label}</p>
          {group.items.map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={onNavigate}
                className={cn(
                  "flex h-8 items-center gap-2 rounded-lg px-2.5 text-[13px] font-medium tracking-[-0.01em]",
                  active ? "bg-[rgba(0,0,0,0.06)] font-semibold text-[#1d1d1f]" : "text-[#1d1d1f] hover:bg-[rgba(0,0,0,0.04)]",
                )}
              >
                <Icon className={cn("size-4 shrink-0", active ? "text-[#0071e3]" : "text-[#6e6e73]")} strokeWidth={1.75} />
                <span className="min-w-0 flex-1 whitespace-normal leading-snug">{item.label}</span>
                {item.href === "/low-stock" && lowCount > 0 ? (
                  <span className="rounded-full bg-[#ff3b30] px-1.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                    {lowCount}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ))}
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
        className="h-8 rounded-lg border-transparent bg-[rgba(0,0,0,0.05)] pr-3 pl-9 text-[13px] shadow-none md:text-[13px] focus-visible:border-[#0071e3] focus-visible:bg-white"
      />
    </form>
  );
}

type ExportKind = "inventory" | "movements" | "reorder";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const { ready, loadError, state, persistError, reload } = useInventory();
  const locations = useLocations();
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [railMore, setRailMore] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraRequest, setCameraRequest] = useState<Promise<MediaStream> | null>(null);
  const [chromeHidden, setChromeHidden] = useState(false);
  const [scrollDeep, setScrollDeep] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [tabTip, setTabTip] = useState<string | null>(null);
  const tipTimer = useRef<number | null>(null);
  const [scanValue, setScanValue] = useState("");
  const [scanFlash, setScanFlash] = useState<"ok" | "bad" | null>(null);
  const [compactTitle, setCompactTitle] = useState(false);
  const headerRef = useElementHeightVar("--app-header-offset");
  const lowCount = state.materials.filter((material) => material.needsRestock).length;
  const mismatchCount = ready ? countBalanceMismatches(state) : 0;
  const drilled =
    params.has("item") ||
    (pathname === "/move" && params.has("material")) ||
    (pathname.startsWith("/suppliers/") && pathname.length > "/suppliers/".length);
  const item = state.materials.find((material) => material.id === params.get("item"));
  const title = item ? item.nameEn.trim() || item.sku : pageTitle(pathname, params.get("type"));
  const activeTab = moreOpen ? 4 : PHONE_TABS.findIndex((tab) => isActive(pathname, tab.href));

  function armTip(label: string) {
    if (tipTimer.current) window.clearTimeout(tipTimer.current);
    tipTimer.current = window.setTimeout(() => setTabTip(label), 420);
  }

  function clearTip() {
    if (tipTimer.current) window.clearTimeout(tipTimer.current);
    tipTimer.current = null;
    setTabTip(null);
  }

  useEffect(() => {
    setCompactTitle(window.scrollY > 28);
    setChromeHidden(false);
    setScrollDeep(false);
    let last = window.scrollY;
    let frame = 0;
    let hidden = false;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const y = window.scrollY;
        const delta = y - last;
        const atTop = y <= 4;
        const atEnd = y + window.innerHeight >= document.documentElement.scrollHeight - 8;
        if (atTop || atEnd || delta < -8) hidden = false;
        else if (delta > 8) hidden = true;
        last = y;
        if (!document.querySelector("[data-testid='material-detail']")) setCompactTitle(y > 28);
        setChromeHidden((current) => (current === hidden ? current : hidden));
        const deep = y > window.innerHeight * 2;
        setScrollDeep((current) => (current === deep ? current : deep));
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [pathname, drilled]);

  useEffect(() => {
    let rail: HTMLElement | null = null;
    const report = () => {
      const next = document.querySelector(".fold-rail");
      if (!(next instanceof HTMLElement) || getComputedStyle(next).display === "none") {
        setRailMore(false);
        return;
      }
      if (next !== rail) {
        rail?.removeEventListener("scroll", report);
        rail = next;
        rail.addEventListener("scroll", report, { passive: true });
      }
      const box = rail.getBoundingClientRect();
      const links = [...rail.querySelectorAll("a")];
      const last = links.at(-1);
      const item = last?.getBoundingClientRect();
      const reachable = !!item && item.height > 8 && item.top >= box.top - 2 && item.bottom <= box.bottom + 2;
      const overflow = Math.round(rail.scrollHeight - rail.clientHeight);
      const below = overflow > 4 && rail.scrollTop + rail.clientHeight < rail.scrollHeight - 4;
      setRailMore(below);
      const name = (last?.textContent || "").trim().replace(/\s+/g, " ");
      console.info(`CZ_RAIL ${links.length} ${overflow} ${reachable ? "reachable" : "below"} ${name}`);
    };
    report();
    window.addEventListener("resize", report);
    const observer = new ResizeObserver(report);
    observer.observe(document.documentElement);
    return () => {
      rail?.removeEventListener("scroll", report);
      window.removeEventListener("resize", report);
      observer.disconnect();
    };
  }, [pathname]);

  useEffect(() => {
    if (!drilled) return;
    setCompactTitle(false);
    let scroller: HTMLElement | null = null;
    const onScroll = () => {
      if (scroller) setCompactTitle(scroller.scrollTop > 28);
    };
    const attach = window.setInterval(() => {
      const next = document.querySelector<HTMLElement>(".item-pane");
      if (!next || next === scroller) return;
      scroller?.removeEventListener("scroll", onScroll);
      scroller = next;
      scroller.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }, 50);
    return () => {
      window.clearInterval(attach);
      scroller?.removeEventListener("scroll", onScroll);
    };
  }, [drilled, item?.id]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const onResize = () => setKeyboardOpen(window.innerHeight - viewport.height > 120);
    viewport.addEventListener("resize", onResize);
    return () => viewport.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const sync = () => {
      setOverlayOpen(document.querySelector("[data-slot='dialog-content'], [data-slot='sheet-content']") !== null);
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let startX = 0;
    let startY = 0;
    function onStart(event: TouchEvent) {
      const touch = event.changedTouches[0];
      startX = touch?.clientX ?? 0;
      startY = touch?.clientY ?? 0;
    }
    function onEnd(event: TouchEvent) {
      if (window.innerWidth >= 768 || !drilled) return;
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = Math.abs(touch.clientY - startY);
      if (startX < 28 && dx > 72 && dy < 48) goBack();
    }
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchend", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchend", onEnd);
    };
  }, [drilled]);

  useEffect(() => {
    let buffer = "";
    let last = 0;
    let rapid = false;
    function flash(kind: "ok" | "bad") {
      setScanFlash(kind);
      window.setTimeout(() => setScanFlash((current) => (current === kind ? null : current)), 220);
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(kind === "ok" ? 40 : [25, 40, 25]);
      }
    }
    function onResult(event: Event) {
      const kind = (event as CustomEvent<string>).detail === "ok" ? "ok" : "bad";
      flash(kind);
    }
    function applyCode(code: string) {
      const matches = resolveScan(code, state.materials, state.supplierProducts);
      if (matches.length === 1) {
        flash("ok");
        toast.success(matches[0].material.nameEn.trim() || matches[0].material.sku);
        window.location.hash = `#/materials?item=${encodeURIComponent(matches[0].material.id)}`;
        return;
      }
      flash("bad");
      if (matches.length > 1) {
        setScanValue(code);
        setScanOpen(true);
        toast.message("Several materials use that code. Choose one.");
        return;
      }
      toast.error(`No material for ${code}`);
    }
    function onHardware(event: Event) {
      if (event.defaultPrevented) return;
      const code = (event as CustomEvent<string>).detail?.trim();
      if (code) applyCode(code);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (window.innerWidth >= 1024) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const field = target?.closest("input, textarea, select, [contenteditable='true']");
      const scanField = target?.closest("[data-scan-field]");
      if (field && !scanField) return;
      if (scanField) return;
      if (event.key === "Enter") {
        const code = buffer.trim();
        buffer = "";
        const wasRapid = rapid;
        rapid = false;
        if (!wasRapid || code.length < 3) return;
        event.preventDefault();
        event.stopPropagation();
        applyCode(code);
        return;
      }
      if (event.key.length !== 1 || event.metaKey || event.ctrlKey || event.altKey) return;
      const now = performance.now();
      if (now - last > 80) {
        buffer = "";
        rapid = false;
      } else {
        rapid = buffer.length > 0;
      }
      last = now;
      buffer += event.key;
    }
    window.addEventListener("cz-scan-result", onResult);
    window.addEventListener("cz-hardware-scan", onHardware);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("cz-scan-result", onResult);
      window.removeEventListener("cz-hardware-scan", onHardware);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [state.materials, state.supplierProducts]);

  useEffect(() => {
    void configureNativeScanner();
    let stop = () => {};
    void listenForHardwareScan((code) => {
      window.dispatchEvent(new CustomEvent("cz-hardware-scan", { detail: code, cancelable: true }));
    }).then((cleanup) => {
      stop = cleanup;
    });
    return () => stop();
  }, []);

  function beginScan() {
    // iOS only allows the camera from the tap itself. Do not await anything first.
    if (!scannerIsNative()) {
      if (cameraScanSupported()) {
        const pending = navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" } },
        });
        setCameraRequest(pending);
        setCameraOpen(true);
        return;
      }
      setScanOpen(true);
      return;
    }
    void beginNativeScan();
  }

  async function beginNativeScan() {
    const status = await nativeScannerStatus();
    if (status?.detected) {
      setScanning(true);
      try {
        await startNativeScan(loadScannerSettings().timeoutMs);
      } catch {
        window.dispatchEvent(new CustomEvent("cz-scan-result", { detail: "bad" }));
        toast.error("No scan");
      } finally {
        setScanning(false);
      }
      return;
    }
    if (cameraScanSupported()) {
      setCameraOpen(true);
      return;
    }
    setScanOpen(true);
  }

  function openScanned(materialId: string) {
    setScanOpen(false);
    setScanValue("");
    window.location.hash = `#/materials?item=${encodeURIComponent(materialId)}`;
  }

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

  const [splashOn, setSplashOn] = useState(true);
  const [splashLeaving, setSplashLeaving] = useState(false);
  useEffect(() => {
    if (!ready || loadError) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setSplashOn(false);
      return;
    }
    setSplashLeaving(true);
    const timer = window.setTimeout(() => setSplashOn(false), 320);
    return () => window.clearTimeout(timer);
  }, [ready, loadError]);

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
    <>
    {ready ? (
    <div className="min-h-dvh bg-[#f5f5f7]">
      <div aria-hidden className="app-aurora pointer-events-none fixed inset-[-20%] z-0 lg:hidden" />
      <div className="relative z-[1] grid min-h-dvh bg-[#f5f5f7] shadow-none max-lg:rounded-none md:grid-cols-[5.75rem_minmax(0,1fr)] lg:min-h-dvh lg:grid-cols-[15.5rem_minmax(0,1fr)]">
        <div className="hidden w-[5.75rem] md:block lg:hidden" aria-hidden />
        <nav
          data-scroll-root=""
          className="fold-rail fixed top-0 left-0 z-30 hidden h-dvh max-h-dvh w-[5.75rem] min-h-0 flex-col items-stretch gap-1.5 overflow-x-hidden overflow-y-auto overscroll-y-contain px-1.5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] touch-pan-y md:flex lg:hidden"
          aria-label="Sections"
        >
          <Logo compact className="mx-auto mt-1 mb-1 size-8 shrink-0" />
          {PHONE_TABS.concat(MORE_ITEMS).map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "fold-tab flex min-h-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 font-medium",
                  item.label.length > 16 ? "h-auto" : "h-11",
                  active ? "bg-[#e7f4fb] text-[#0071e3]" : "text-[#3d4d5c]",
                )}
              >
                <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
                <span className={cn("max-w-full text-center text-[11px] leading-tight tracking-tight", item.label.length > 16 ? "whitespace-normal" : "whitespace-nowrap")}>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        {railMore ? (
          <button
            type="button"
            data-testid="fold-rail-more"
            aria-label="More sections"
            className="fixed bottom-3 left-2 z-40 hidden h-8 w-[4.75rem] items-center justify-center rounded-full bg-white text-[#0071e3] shadow-[0_8px_18px_-10px_rgba(18,96,158,0.8)] ring-1 ring-[#d5dee6] md:flex lg:hidden"
            onClick={() => document.querySelector(".fold-rail")?.scrollBy({ top: 220, behavior: "smooth" })}
          >
            <ChevronDown className="size-5" strokeWidth={1.75} />
          </button>
        ) : null}

        <aside
          className="sticky top-0 hidden h-dvh flex-col border-r border-[rgba(0,0,0,0.08)] bg-[rgba(245,245,247,0.86)] backdrop-blur-xl lg:flex"
          style={{ top: "var(--app-frame-inset)" }}
        >
          <div className="px-4 pt-5 pb-4">
            <Logo />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
            <SideNav pathname={pathname} lowCount={lowCount} />
          </div>
        </aside>

        <div className={cn("min-w-0", drilled || compactTitle ? "max-lg:pt-[calc(3.5rem+env(safe-area-inset-top))]" : "max-lg:pt-[env(safe-area-inset-top)]")}>
          <div aria-hidden className="app-frame-mask" />
          <header
            ref={headerRef}
            className="sticky z-30 border-b border-[rgba(0,0,0,0.06)] bg-white max-lg:fixed max-lg:inset-x-0 max-lg:top-0 max-lg:rounded-none max-lg:border-0 max-lg:bg-white max-lg:shadow-none max-lg:pt-[env(safe-area-inset-top)] lg:top-[var(--app-frame-inset)]"
          >
            <div className={cn("flex h-14 items-center gap-1 px-2 lg:hidden", !drilled && !compactTitle && "max-lg:hidden")}>
              {drilled ? (
                <button
                  type="button"
                  onClick={() => goBack()}
                  className="grid size-11 place-items-center rounded-xl text-[#0071e3]"
                  aria-label="Back"
                >
                  <ArrowLeft className="size-6" strokeWidth={1.75} />
                </button>
              ) : (
                <span className="w-3" />
              )}
              <h1
                data-testid={item ? "item-title" : undefined}
                className={cn(
                  "min-w-0 flex-1 truncate text-lg font-semibold text-[#2b2b2b] transition-opacity duration-150",
                  !compactTitle && "phone-title-rest",
                )}
              >
                {title}
              </h1>
              {item ? <CommonStar czCode={item.czCode} /> : null}
              {compactTitle && !drilled && LIST_ROUTES.has(pathname) ? (
                <button
                  type="button"
                  className="grid size-11 place-items-center rounded-full text-[#0071e3]"
                  aria-label="Search"
                  onClick={focusPageSearch}
                >
                  <Search className="size-5" strokeWidth={1.75} />
                </button>
              ) : null}
            </div>
            <div className="hidden flex-wrap items-center gap-2 px-3 py-3 lg:flex lg:flex-nowrap lg:px-6">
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
                <TradifyLink />
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="outline" className="h-8 rounded-full bg-white px-3 text-[13px] shadow-[0_0_0_0.5px_rgba(0,0,0,0.08)]" />}>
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
          <main className="min-w-0 overflow-x-clip px-4 py-4 pb-[calc(168px+env(safe-area-inset-bottom))] md:pb-20 lg:px-8 lg:py-5 lg:pb-10">
            <PullToRefresh
              enabled
              onRefresh={async () => {
                await Promise.all([reload(), locations.reload()]);
              }}
            >
            <div key={pathname} className="app-rise">
              {drilled ? null : (
                <p aria-hidden className={cn("app-large-title pt-1 pb-3 text-[32px] font-bold tracking-tight text-[#1c1c1e] lg:hidden", title.length > 18 ? "leading-tight whitespace-normal" : "leading-none")}>{title}</p>
              )}
              {children}
            </div>
            </PullToRefresh>
          </main>
        </div>
      </div>

      {scrollDeep && !keyboardOpen && !overlayOpen ? (
        <button
          type="button"
          data-testid="scroll-top"
          className="phone-top fixed left-1/2 z-40 grid size-10 -translate-x-1/2 place-items-center rounded-full bg-white text-[#0071e3] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.35)] md:hidden"
          style={{ bottom: "calc(env(safe-area-inset-bottom) + 16px + 60px + 12px)" }}
          aria-label="Scroll to top"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          <ChevronUp className="size-5" strokeWidth={1.75} />
        </button>
      ) : null}

      <div
        data-testid="phone-chrome"
        data-chrome={chromeHidden || keyboardOpen || overlayOpen || moreOpen || scanOpen || cameraOpen || scanning ? "hidden" : "shown"}
        className={cn(
          "phone-dock pointer-events-none fixed inset-x-4 z-40 flex items-center justify-center gap-3 md:hidden",
          (chromeHidden || keyboardOpen || overlayOpen || moreOpen || scanOpen || cameraOpen || scanning) && "phone-dock-hidden",
        )}
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 16px)" }}
      >
        <nav className="phone-capsule pointer-events-auto" aria-label="Mobile">
          <span
            aria-hidden
            className="phone-capsule-thumb"
            style={{ transform: `translate3d(calc(${Math.max(activeTab, 0)} * 100%), -50%, 0)`, opacity: activeTab < 0 ? 0 : 1 }}
          />
          {PHONE_TABS.map((item) => {
            const active = isActive(pathname, item.href) && !moreOpen;
            const Icon = item.icon;
            return (
              <a
                key={item.href}
                href={`#${item.href}`}
                aria-label={item.label}
                aria-current={active ? "page" : undefined}
                title={item.label}
                className={cn("phone-tab", active && "phone-tab-active")}
                onPointerDown={() => armTip(item.label)}
                onPointerUp={clearTip}
                onPointerLeave={clearTip}
                onPointerCancel={clearTip}
                onClick={(event) => {
                  event.preventDefault();
                  clearTip();
                  replaceHash(item.href);
                }}
              >
                <Icon className="size-6" strokeWidth={1.75} />
                {tabTip === item.label ? <span className="phone-tab-tip">{item.label}</span> : null}
              </a>
            );
          })}
          <button
            type="button"
            className={cn("phone-tab", moreOpen && "phone-tab-active")}
            aria-label="More"
            aria-expanded={moreOpen}
            title="More"
            onPointerDown={() => armTip("More")}
            onPointerUp={clearTip}
            onPointerLeave={clearTip}
            onPointerCancel={clearTip}
            onClick={() => {
              clearTip();
              setMoreOpen(true);
            }}
          >
            <MoreHorizontal className="size-6" strokeWidth={1.75} />
            {tabTip === "More" ? <span className="phone-tab-tip">More</span> : null}
          </button>
        </nav>
        <button
          type="button"
          className="pointer-events-auto grid size-[60px] shrink-0 place-items-center rounded-full bg-primary text-white shadow-[0_10px_24px_-12px_rgba(18,96,158,0.9)]"
          aria-label="Scan"
          onClick={() => void beginScan()}
        >
          <ScanLine className="size-7" strokeWidth={1.75} />
        </button>
      </div>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl pb-[env(safe-area-inset-bottom)]">
          <SheetHeader>
            <SheetTitle>More</SheetTitle>
            <SheetDescription className="sr-only">More</SheetDescription>
          </SheetHeader>
          <ul className="grid grid-cols-2 gap-2 px-4 pb-4">
            {MORE_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <a
                    href={`#${item.href}`}
                    className="flex min-h-14 items-center gap-3 rounded-2xl bg-[#f4f8fb] px-3 text-sm font-medium text-[#2b2b2b]"
                    onClick={(event) => {
                      event.preventDefault();
                      setMoreOpen(false);
                      replaceHash(item.href);
                    }}
                  >
                    <Icon className="size-5 text-[#0071e3]" strokeWidth={1.75} />
                    <span className="min-w-0 flex-1 whitespace-normal leading-snug">{item.label}</span>
                    {item.href === "/low-stock" && lowCount > 0 ? (
                      <span className="rounded-full bg-[#d9342b] px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                        {lowCount}
                      </span>
                    ) : null}
                    <ChevronRight className="size-4 text-[#8aa0b0]" />
                  </a>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-3 px-4 pb-4">
            <TradifyLink />
            <Button type="button" variant="outline" className="h-11 bg-white" onClick={() => exportCsv("inventory")}>
              Export inventory
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {scanning ? (
        <div className="pointer-events-none fixed inset-0 z-[75] grid place-items-center bg-[#0b0f14]/55 lg:hidden" data-testid="scanning">
          <div className="scan-laser h-1 w-48 rounded-full bg-[#0071e3]" />
          <p className="mt-4 text-sm font-medium text-white">Scanning…</p>
        </div>
      ) : null}
      {cameraOpen ? (
        <ScanCapture
          streamRequest={cameraRequest}
          onCode={(code) => {
            setCameraOpen(false);
            setCameraRequest(null);
            window.dispatchEvent(new CustomEvent("cz-hardware-scan", { detail: code, cancelable: true }));
          }}
          onClose={() => {
            setCameraOpen(false);
            setCameraRequest(null);
          }}
        />
      ) : null}
      <Sheet open={scanOpen} onOpenChange={setScanOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl pb-[env(safe-area-inset-bottom)]">
          <SheetHeader>
            <SheetTitle>Scan</SheetTitle>
            <SheetDescription className="sr-only">Scan</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-4">
            <ScanSearchField
              autoFocus
              value={scanValue}
              onChange={setScanValue}
              materials={state.materials}
              offers={state.supplierProducts}
              onScan={(material) => openScanned(material.id)}
              placeholder={SCAN_SEARCH_PLACEHOLDER}
              ariaLabel="Scan or search"
              inputClassName="h-14 text-lg"
            />
          </div>
        </SheetContent>
      </Sheet>

      {scanFlash ? (
        <div
          aria-hidden
          className={cn(
            "pointer-events-none fixed inset-0 z-[70] lg:hidden",
            scanFlash === "ok" ? "scan-flash-ok bg-[#0071e3]/30" : "scan-flash-bad bg-[#d9342b]/35",
          )}
        />
      ) : null}

      <Toaster theme="light" position="top-center" />
    </div>
    ) : null}
    {splashOn && !loadError ? (
      <div className={cn("splash-screen", splashLeaving && "splash-leaving")} data-testid="splash" role="status" aria-label="Loading">
        <img src={logoFull} alt="Coolzone Heating & Cooling" className="splash-logo" />
      </div>
    ) : null}
    </>
  );
}
