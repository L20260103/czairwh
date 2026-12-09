import { useCallback, useRef, useState, type ReactNode } from "react";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAppLayout } from "@/lib/layout";
import { cn } from "@/lib/utils";

/**
 * 把元素边框盒高度写到 <html> 上，供吸顶条和表头计算 top。
 * 用回调 ref：顶栏在数据加载完才挂上，高度变了（换行、横幅、展开「最近用过」）也会跟着更新。
 */
export function useElementHeightVar(name: `--${string}`) {
  const cleanupRef = useRef<(() => void) | null>(null);
  const setRef = useCallback(
    (el: HTMLElement | null) => {
      cleanupRef.current?.();
      cleanupRef.current = null;
      const root = document.documentElement;
      if (!el) {
        root.style.setProperty(name, "0px");
        return;
      }
      const apply = () => {
        root.style.setProperty(name, `${el.getBoundingClientRect().height}px`);
      };
      apply();
      const observer = new ResizeObserver(apply);
      observer.observe(el);
      cleanupRef.current = () => {
        observer.disconnect();
        root.style.setProperty(name, "0px");
      };
    },
    [name],
  );
  return setRef;
}

/**
 * 列表页的搜索 / 筛选条。position: sticky，贴在应用顶栏下面。
 * 背景用不透明的页面色，避免行滚到条下面时透出来。
 * z-20：高于表格行和表头（z-10），低于顶栏（z-30）以及对话框、下拉（z-50 / z-80）。
 * 祖先不能是 overflow: hidden/auto，否则吸顶参照的是那一层而不是页面，top 会把条往下压到正文上。
 * main 用 overflow-x: clip，避免变成滚动容器。
 */
export function StickyToolbar({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useElementHeightVar("--sticky-toolbar-height");

  return (
    <div
      ref={ref}
      data-slot="sticky-toolbar"
      data-testid="sticky-toolbar"
      className={cn(
        "z-20 min-w-0 border-b border-black/5 bg-[#f5f5f7] pt-2 pb-3 max-lg:relative max-lg:mb-3 lg:sticky lg:mb-3",
        className,
      )}
      style={{ top: "calc(var(--app-frame-inset, 0px) + var(--app-header-offset, 0px) - 1px)" }}
    >
      {children}
    </div>
  );
}

/**
 * 手机上只吸顶搜索框。筛选跟着页面滚走，避免吸顶块把卡片标题和按钮挤到顶栏与底栏之间。
 * 大屏（lg+）筛选仍留在吸顶条里。filters 会画两次，一次用 CSS 藏起来，所以不要在里面放会重复挂载的对话框。
 */
export function StickySearch({
  search,
  filters,
  filtersActive = false,
  mobileActions,
}: {
  search: ReactNode;
  filters?: () => ReactNode;
  filtersActive?: boolean;
  /** Phone chips that sit on one row. Receives the opener for the filters sheet. */
  mobileActions?: (openFilters: () => void) => ReactNode;
}) {
  const desktop = useAppLayout() === "desktop";
  const [open, setOpen] = useState(false);
  const openFilters = () => setOpen(true);
  return (
    <>
      <StickyToolbar>
        <div className="grid min-w-0 gap-2">
          {search}
          {filters && desktop ? <div className="min-w-0">{filters()}</div> : null}
          {filters && !desktop ? (
            mobileActions ? (
              mobileActions(openFilters)
            ) : (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={cn("oui-chip", filtersActive && "oui-chip-on")}
                  aria-expanded={open}
                  onClick={openFilters}
                >
                  Filters{filtersActive ? " · On" : ""}
                </button>
              </div>
            )
          ) : null}
        </div>
      </StickyToolbar>
      {filters && !desktop ? (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" className="rounded-t-3xl pb-[env(safe-area-inset-bottom)]">
            <SheetHeader>
              <SheetTitle>Filters</SheetTitle>
              <SheetDescription className="sr-only">Filters</SheetDescription>
            </SheetHeader>
            <div className="grid gap-3 px-4 pb-4">{filters()}</div>
          </SheetContent>
        </Sheet>
      ) : null}
    </>
  );
}
