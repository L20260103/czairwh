import { useSyncExternalStore, type AnchorHTMLAttributes } from "react";

/**
 * 极简 hash 路由：地址形如 index.html#/materials?q=铜管。
 * 单文件离线打开（file://）时也能用。
 */
function readHashLocation(): { pathname: string; search: string } {
  if (typeof window === "undefined") return { pathname: "/", search: "" };
  const hash = window.location.hash.replace(/^#/, "");
  const queryStart = hash.indexOf("?");
  const rawPath = (queryStart === -1 ? hash : hash.slice(0, queryStart)) || "/";
  const pathname = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  return {
    pathname: pathname === "" ? "/" : pathname,
    search: queryStart === -1 ? "" : hash.slice(queryStart + 1),
  };
}

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notifyAll() {
  listeners.forEach((listener) => listener());
}

/** 侧边栏里的页面。旧的 #/guide 不在其中，会回到总览。 */
const KNOWN_PAGE_PREFIXES = ["/common", "/inventory", "/map", "/move", "/history", "/reorder", "/low-stock", "/materials", "/labels", "/suppliers", "/categories", "/employees", "/scanner", "/orders", "/receipts", "/services", "/tools"];

function isKnownPage(pathname: string): boolean {
  if (pathname === "/") return true;
  return KNOWN_PAGE_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/** 未知路径，以及已删除的「假设与范围」(#/guide)，改写到总览。 */
function redirectUnknownHash(): void {
  if (isKnownPage(readHashLocation().pathname)) return;
  const next = new URL(window.location.href);
  next.hash = "#/";
  window.history.replaceState(null, "", next);
}

/** The old receipts page is the Receipts segment of Orders. */
function redirectReceiptsHash(): void {
  const { pathname, search } = readHashLocation();
  if (pathname !== "/receipts") return;
  const params = new URLSearchParams(search);
  params.set("tab", "receipts");
  const next = new URL(window.location.href);
  next.hash = `#/orders?${params.toString()}`;
  window.history.replaceState(null, "", next);
}

if (typeof window !== "undefined") {
  redirectUnknownHash();
  redirectReceiptsHash();
  window.addEventListener("hashchange", () => {
    redirectUnknownHash();
    redirectReceiptsHash();
    notifyAll();
  });
}

/** 把 href 转成 hash 里的路径。 */
export function toHashPath(href: string): string {
  if (href.startsWith("#")) return href.slice(1);
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("/")) return href;
  return `/${href}`;
}

export function usePathname(): string {
  return useSyncExternalStore(
    subscribe,
    () => readHashLocation().pathname,
    () => "/",
  );
}

export function useSearchParams(): URLSearchParams {
  const search = useSyncExternalStore(
    subscribe,
    () => readHashLocation().search,
    () => "",
  );
  return new URLSearchParams(search);
}

/** 换到另一个 hash，并替换当前历史，给底部标签用，避免一层层堆返回。 */
export function replaceHash(href: string): void {
  if (typeof window === "undefined") return;
  const next = `#${toHashPath(href)}`;
  if (window.location.hash === next) return;
  const url = new URL(window.location.href);
  url.hash = next;
  window.history.replaceState(null, "", url);
  notifyAll();
}

/** 在当前页上推进一层（例如打开一件货）。浏览器返回会回到列表。 */
export function pushSearchParams(mutate: (params: URLSearchParams) => void): void {
  if (typeof window === "undefined") return;
  const { pathname, search } = readHashLocation();
  const params = new URLSearchParams(search);
  mutate(params);
  for (const [key, value] of [...params.entries()]) {
    if (!value.trim()) params.delete(key);
  }
  const nextSearch = params.toString();
  const nextHash = `#${pathname}${nextSearch ? `?${nextSearch}` : ""}`;
  if (window.location.hash === nextHash) return;
  window.location.hash = nextHash;
}

export function goBack(): void {
  if (typeof window === "undefined") return;
  if (window.history.length > 1) window.history.back();
  else window.location.hash = "#/";
}

/** 改当前页的查询串，不换路径。空值会被删掉。内容没变时不写历史。 */
export function replaceSearchParams(mutate: (params: URLSearchParams) => void): void {
  if (typeof window === "undefined") return;
  const { pathname, search } = readHashLocation();
  const params = new URLSearchParams(search);
  mutate(params);
  for (const [key, value] of [...params.entries()]) {
    if (!value.trim()) params.delete(key);
  }
  const nextSearch = params.toString();
  if (nextSearch === new URLSearchParams(search).toString()) return;
  const url = new URL(window.location.href);
  url.hash = `${pathname}${nextSearch ? `?${nextSearch}` : ""}`;
  window.history.replaceState(null, "", url);
  notifyAll();
}

export function Link({ href, onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      {...props}
      href={`#${toHashPath(href)}`}
      onClick={(event) => {
        onClick?.(event);
      }}
    />
  );
}
