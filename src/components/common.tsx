import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Link } from "@/lib/router";

/** 长列表先画出这么多行，点「显示更多」再加一截。搜索仍先在全部行上做。 */
export const VISIBLE_ROW_STEP = 150;

/** 筛选条件变了就回到第一截，避免换关键词后还画着上一轮展开的几千行。 */
export function useVisibleLimit(resetKey: string, step = VISIBLE_ROW_STEP): [number, () => void] {
  const [limit, setLimit] = useState(step);
  const [seenKey, setSeenKey] = useState(resetKey);
  if (seenKey !== resetKey) {
    setSeenKey(resetKey);
    setLimit(step);
  }
  const activeLimit = seenKey === resetKey ? limit : step;
  return [activeLimit, () => setLimit((current) => current + step)];
}

export function ShowMore({ onClick }: { onClick: () => void }) {
  return (
    <div className="mt-4 flex justify-center">
      <Button type="button" variant="outline" className="h-11 bg-white px-4" onClick={onClick}>
        Show more
      </Button>
    </div>
  );
}

/** Home / current page, under the title. */
export function PageBreadcrumb({ current }: { current: string }) {
  return (
    <nav aria-label="Breadcrumb" className="mt-1 text-sm text-[#6d7b86]">
      <ol className="flex flex-wrap items-center gap-1.5">
        <li>
          <Link href="/" className="hover:text-[#12609e]">
            Home
          </Link>
        </li>
        <li aria-hidden className="text-[#c5d0d8]">
          /
        </li>
        <li className="font-medium text-[#12609e]" aria-current="page">
          {current}
        </li>
      </ol>
    </nav>
  );
}

/** 页面标题 + 说明。 */
export function PageHeader({
  title,
  children,
  descriptionClassName,
}: {
  title: string;
  children?: ReactNode;
  descriptionClassName?: string;
}) {
  return (
    <div className="mb-5 max-lg:mb-0">
      <h1 className="text-2xl font-semibold tracking-tight text-[#2b2b2b] max-lg:sr-only">{title}</h1>
      <div className="max-lg:hidden">
        <PageBreadcrumb current={title} />
      </div>
      {children ? (
        <div className={`mt-2 max-w-3xl text-sm leading-6 text-muted-foreground ${descriptionClassName ?? ""}`}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** 表单字段：标签 + 控件 + 错误或提示。 */
export function FormField({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: ReactNode;
  htmlFor?: string;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={htmlFor} className="text-[#2b2b2b]">
        {label}
      </Label>
      {children}
      {error ? (
        <p className="text-xs leading-5 text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs leading-5 text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** 空列表提示。 */
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="oui-empty rounded-2xl border border-dashed border-[#d5e3ee] bg-[#f8fbfd] px-4 py-10 text-center max-lg:border-0">
      <div className="oui-empty-mark" aria-hidden />
      <p className="font-medium text-[#2b2b2b]">{title}</p>
      {children ? <div className="mt-1 text-sm text-muted-foreground">{children}</div> : null}
    </div>
  );
}
