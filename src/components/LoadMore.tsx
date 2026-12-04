import { useEffect, useRef } from "react";

/** Sits in the list flow. Scrolling it into view loads the next page; the button still works as a tap. */
export function LoadMore({
  label,
  loading = false,
  onLoad,
  testId,
}: {
  label: string;
  loading?: boolean;
  onLoad: () => void;
  testId: string;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const onLoadRef = useRef(onLoad);
  const busy = useRef(false);
  onLoadRef.current = onLoad;

  useEffect(() => {
    const el = ref.current;
    if (!el || loading) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting) || busy.current) return;
        busy.current = true;
        onLoadRef.current();
        window.setTimeout(() => {
          busy.current = false;
        }, 350);
      },
      { rootMargin: "180px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading]);

  return (
    <div className="list-more relative z-[1] mt-4 flex justify-center">
      <button
        ref={ref}
        type="button"
        className="oui-chip h-11 min-w-28 px-5"
        data-testid={testId}
        disabled={loading}
        onClick={() => {
          if (busy.current) return;
          busy.current = true;
          onLoadRef.current();
          window.setTimeout(() => {
            busy.current = false;
          }, 350);
        }}
      >
        {loading ? "Loading…" : label}
      </button>
    </div>
  );
}
